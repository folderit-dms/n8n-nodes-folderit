import type { IDataObject, IPollFunctions } from 'n8n-workflow';
import { UserError } from 'n8n-workflow';
import { collection, request, validateUid } from './api';

function unverified(): never {
	throw new UserError(
		'Could not verify the final approval and exact reviewed version. Check task and file access. Checkpoint was not advanced.',
	);
}

function responseTime(task: IDataObject): number {
	const value = task.responseTime;
	if (typeof value !== 'string') return unverified();
	// Folderit task timestamps are UTC and can omit the zone suffix.
	const ms = Date.parse(/(Z|[+-]\d\d:\d\d)$/.test(value) ? value : value + 'Z');
	if (!Number.isFinite(ms)) return unverified();
	return Math.floor(ms / 1000);
}

// A task acceptance is an individual decision. Only the matching final response
// in a successfully completed built-in approval can identify the reviewed file.
export async function approvedTaskVersion(
	context: IPollFunctions,
	account: string,
	row: IDataObject,
	normalized: IDataObject,
	deadline: number,
	snapshot: string,
): Promise<string | undefined> {
	const file = validateUid(normalized.entityUid as string);
	const path = '/entities/' + file;
	const checkTime = () => {
		if (Date.now() >= deadline)
			throw new UserError('Approval lookup time limit reached. Checkpoint was not advanced.');
	};
	checkTime();
	const entity = await request(context, account, 'GET', path, undefined, {
		fields: 'uid,accountUid,type,deletedAt,taskStatus',
		expand: 'taskStatus',
	});
	if (
		entity?.uid !== file ||
		entity.accountUid !== account ||
		entity.deletedAt != null ||
		!['file', 'asic'].includes(entity.type)
	)
		return unverified();
	const aggregate = entity.taskStatus?.approval;
	if (!aggregate) return unverified();
	if (aggregate.status !== 'completed' || aggregate.outcome !== 'success') return undefined;

	const approvals: IDataObject[] = [];
	const seen = new Set<string>();
	for (let page = 1; page <= 10; page++) {
		checkTime();
		const tasks = collection(
			await request(context, account, 'GET', path + '/tasks', undefined, {
				page,
				'per-page': 100,
				sort: 'uid',
				expand: 'fileVersion',
				fields:
					'uid,accountUid,entityUid,methodValue,baseMethodValue,status,fileVersionUid,fileVersion,responseTime',
			}),
		);
		for (const task of tasks) {
			if (
				typeof task.uid !== 'string' ||
				seen.has(task.uid) ||
				task.accountUid !== account ||
				task.entityUid !== file
			)
				return unverified();
			seen.add(task.uid);
			if (task.methodValue === 'approval' && task.baseMethodValue === 10) approvals.push(task);
		}
		if (tasks.length < 100) break;
		if (page === 10) return unverified();
	}
	const current = approvals.find((t) => t.uid === normalized.taskUid);
	if (
		!current ||
		current.status !== 'complete' ||
		typeof row.time !== 'number' ||
		typeof current.fileVersionUid !== 'string'
	)
		return unverified();
	const time = responseTime(current);
	if (approvals.some((t) => t.status === 'complete' && responseTime(t) > time)) return undefined;
	if (time !== row.time) return unverified();
	// Response times have only second precision. If the audit head changed while
	// resolving tied decisions, re-read in sequence order on the next poll.
	if (approvals.some((t) => t !== current && t.status === 'complete' && responseTime(t) === time)) {
		checkTime();
		const [head] = collection(
			await request(context, account, 'GET', '/audit/accountLog', undefined, {
				page: 1,
				'per-page': 1,
				sort: '-id',
				fields: 'id',
			}),
		);
		if (String(head?.id) !== snapshot)
			throw new UserError(
				'Audit history changed during simultaneous approvals. Retry the poll. Checkpoint was not advanced.',
			);
	}
	const version = current.fileVersion as IDataObject | null;
	if (version?.isAvailable !== true || typeof version.uid !== 'string') return unverified();
	// A pin can be a major version. Never substitute it for the reviewed minor.
	for (const other of approvals) {
		if (
			other.fileVersionUid !== current.fileVersionUid ||
			other.status === 'discarded' ||
			other.status === 'deleted'
		)
			continue;
		if (
			other.status !== 'complete' ||
			(other.fileVersion as IDataObject | null)?.uid !== version.uid
		)
			return unverified();
	}
	return validateUid(version.uid);
}
