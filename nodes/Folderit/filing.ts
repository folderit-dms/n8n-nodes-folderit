import type { IDataObject, IExecuteFunctions } from 'n8n-workflow';
import { UserError, NodeOperationError } from 'n8n-workflow';
import { collection, connectionInfo, request, validateUid } from './api';
import { paged } from './control';

function verifyChild(row: IDataObject, account: string, parent: string, kind: 'files' | 'folders') {
	if (
		!row ||
		row.accountUid !== account ||
		row[kind === 'files' ? 'folderUid' : 'parentUid'] !== parent ||
		typeof row.uid !== 'string' ||
		validateUid(row.uid) !== row.uid ||
		typeof row.name !== 'string' ||
		!row.name ||
		row.deletedAt != null ||
		(kind === 'files' && row.type !== undefined && row.type !== 'file')
	)
		throw new UserError(
			'Could not verify an active item in the expected account and parent folder. Check the destination before retrying.',
		);
}
export async function checkFolder(
	context: IExecuteFunctions,
	account: string,
	parent: string,
): Promise<IDataObject> {
	const scope = await connectionInfo(context, account);
	const folder = await request(context, account, 'GET', '/folders/' + parent);
	if (
		folder.uid !== parent ||
		folder.accountUid !== account ||
		folder.deletedAt != null ||
		typeof folder.name !== 'string'
	)
		throw new UserError(
			'Cannot verify the selected folder. Check the account and choose an accessible folder.',
		);
	const [file] = collection(
		await request(context, account, 'GET', `/folders/${parent}/files`, undefined, {
			page: 1,
			'per-page': 1,
		}),
	);
	if (file) verifyChild(file, account, parent, 'files');
	return {
		...scope,
		folderUid: parent,
		folderName: folder.name,
		fileUid: file?.uid ?? null,
		fileName: file?.name ?? null,
		nextStep: file
			? 'Use fileUid with File → Get or File → Download.'
			: 'No visible files. Choose a folder with a test document or check read permissions.',
	};
}

async function matchChild(
	context: IExecuteFunctions,
	account: string,
	parent: string,
	kind: 'files' | 'folders',
	name: string,
) {
	// Use the entire direct listing. Search indexes can be stale or return descendants.
	const rows = await paged(context, account, `/folders/${parent}/${kind}`, 10000);
	const folded = name.normalize('NFC').toLowerCase();
	let found: IDataObject | undefined;
	for (const row of rows) {
		verifyChild(row, account, parent, kind);
		const candidate = String(row.name);
		if (candidate.normalize('NFC').toLowerCase() !== folded) continue;
		if (found || candidate !== name)
			throw new UserError(
				'Ambiguous destination. Multiple or similar names exist. Use an exact UID or rename the item.',
			);
		found = row;
	}
	return found;
}

export async function ensurePath(
	context: IExecuteFunctions,
	account: string,
	parent: string,
	path: string,
): Promise<IDataObject> {
	const parts = typeof path === 'string' ? path.split('/') : [];
	if (
		!parts.length ||
		parts.length > 20 ||
		parts.some(
			(p) =>
				!p ||
				p !== p.trim() ||
				p === '.' ||
				p === '..' ||
				Array.from(p).length > 255 ||
				p.includes('\\') ||
				Array.from(p).some((c) => c.charCodeAt(0) < 32),
		)
	)
		throw new UserError(
			'Enter a relative path with 1 to 20 folder names, each up to 255 characters. Remove blank levels, surrounding spaces, backslashes and dot segments.',
		);
	const visited = new Set([parent]);
	const levels: IDataObject[] = [];
	for (const name of parts) {
		const existing = await matchChild(context, account, parent, 'folders', name);
		let child = existing;
		if (!child) {
			try {
				child = (await request(context, account, 'POST', '/folders', {
					parentUid: parent,
					name,
					returnDuplicateFolder: true,
				})) as IDataObject;
			} catch {
				throw new NodeOperationError(
					context.getNode(),
					`Could not confirm folder level ${levels.length + 1}. Earlier levels may exist. Inspect the path before retrying.`,
				);
			}
		}
		verifyChild(child, account, parent, 'folders');
		const uid = String(child.uid);
		if (child.name !== name || visited.has(uid))
			throw new UserError(
				'Cannot verify the returned folder path. Inspect the destination before retrying.',
			);
		visited.add(uid);
		levels.push({ uid, name, parentUid: parent, reused: !!existing });
		parent = uid;
	}
	return { uid: parent, folderUid: parent, path, levels };
}

export async function duplicateTarget(
	context: IExecuteFunctions,
	account: string,
	parent: string,
	fileName: string | undefined,
	policy: unknown,
) {
	if (policy === 'upload') return;
	if (policy !== 'skip' && policy !== 'version')
		throw new UserError('Choose a supported duplicate policy.');
	if (!fileName || fileName.trim() !== fileName || /[\\/]/.test(fileName))
		throw new UserError(
			'Duplicate handling requires a binary file name without path separators or surrounding spaces.',
		);
	const match = await matchChild(context, account, parent, 'files', fileName);
	if (!match) return;
	const current = await request(context, account, 'GET', '/files/' + String(match.uid));
	verifyChild(current, account, parent, 'files');
	if (
		current.uid !== match.uid ||
		current.name !== fileName ||
		!match.versionUid ||
		current.versionUid !== match.versionUid
	)
		throw new UserError(
			'The matching file changed or its version could not be verified. Inspect the destination before retrying.',
		);
	return { uid: String(match.uid), versionUid: validateUid(current.versionUid) };
}
