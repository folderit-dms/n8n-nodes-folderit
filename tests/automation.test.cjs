const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Folderit } = require('../dist/nodes/Folderit/Folderit.node');
const { FolderitTrigger } = require('../dist/nodes/Folderit/FolderitTrigger.node');
const { NodeHelpers } = require('n8n-workflow');

function context(input, respond, state = {}) {
	const params = { accountUid: 'acct', ...input };
	const calls = [];
	return {
		calls,
		getNode: () => ({
			name: 'Test',
			type: 'n8n-nodes-folderit.folderit',
			typeVersion: 1,
			position: [0, 0],
			parameters: params,
		}),
		getNodeParameter: (name, index, fallback) =>
			params[name] ?? (typeof index === 'number' ? fallback : index),
		getInputData: () => [{ json: {} }],
		continueOnFail: () => false,
		getWorkflowStaticData: () => state,
		getMode: () => params.mode || 'trigger',
		getActivationMode: () => 'activate',
		helpers: {
			httpRequestWithAuthentication: async (_, o) => {
				const path = new URL(o.url).pathname.replace('/v2/accounts/acct', '');
				calls.push({ ...o, path });
				return respond(path, o);
			},
			assertBinaryData: () => ({ fileName: 'invoice.pdf', mimeType: 'application/pdf' }),
			getBinaryDataBuffer: async () => Buffer.from('test'),
			httpRequest: async () => ({}),
		},
	};
}
const run = (c) => Folderit.prototype.execute.call(c);
const poll = (c) => FolderitTrigger.prototype.poll.call(c);
const file = {
	uid: 'doc',
	accountUid: 'acct',
	folderUid: 'root',
	name: 'invoice.pdf',
	versionUid: 'v1',
};
const check = { resource: 'connection', operation: 'checkFolder', folderUid: 'root' };
test('first run verifies scope and reads one file without returning unrelated fields', async () => {
	const c = context(check, (p) =>
		p === ''
			? { uid: 'acct' }
			: p === '/folders/root'
				? { uid: 'root', accountUid: 'acct', name: 'Demo' }
				: [{ ...file, private: 'omit' }],
	);
	const [[{ json }]] = await run(c);
	assert.equal(json.fileUid, 'doc');
	assert.equal(json.fileName, 'invoice.pdf');
	assert.equal(json.folderName, 'Demo');
	assert.equal(json.accountUid, 'acct');
	assert(!JSON.stringify(json).includes('omit'));
	assert(c.calls.every((o) => o.method === 'GET'));
	assert.equal(c.calls.at(-1).qs['per-page'], 1);
});
test('empty folder gives an actionable result and a mismatched account fails before file access', async () => {
	const c = context(check, (p) =>
		p === ''
			? { uid: 'acct' }
			: p === '/folders/root'
				? { uid: 'root', accountUid: 'acct', name: 'Demo' }
				: [],
	);
	const [[{ json }]] = await run(c);
	assert.equal(json.fileUid, null);
	assert.match(json.nextStep, /folder/i);
	await assert.rejects(
		run(context(check, (p) => (p === '' ? { uid: 'acct' } : { uid: 'root', accountUid: 'wrong' }))),
		/folder/i,
	);
});
const pathParams = {
	resource: 'folder',
	operation: 'ensurePath',
	folderUid: 'root',
	folderPath: 'Acme/2026/Invoices',
};
const folder = (uid, name, parentUid) => ({ uid, name, parentUid, accountUid: 'acct' });
test('path reuses an existing prefix and creates each missing child under its verified parent', async () => {
	const c = context(pathParams, (p, o) =>
		p === '/folders/root/folders'
			? [folder('first', 'Acme', 'root')]
			: o.method === 'GET'
				? []
				: folder(o.body.name === '2026' ? 'year' : 'last', o.body.name, o.body.parentUid),
	);
	const [[{ json }]] = await run(c);
	assert.equal(json.folderUid, 'last');
	assert.deepEqual(
		c.calls.filter((o) => o.method === 'POST').map((o) => o.body),
		[
			{ parentUid: 'first', name: '2026', returnDuplicateFolder: true },
			{ parentUid: 'year', name: 'Invoices', returnDuplicateFolder: true },
		],
	);
});
test('invalid path suffixes stop before any create', async () => {
	for (const folderPath of [
		'A/..',
		'A//B',
		'/A',
		'A/ B',
		'A/',
		'A/evil\\dir',
		'A/.',
		'A/' + 'a'.repeat(256),
	]) {
		const c = context({ ...pathParams, folderPath }, () => []);
		await assert.rejects(run(c), /path|level/i);
		assert.equal(c.calls.length, 0);
	}
});
test('ambiguous children and moved or wrong-parent results stop traversal', async () => {
	await assert.rejects(
		run(context(pathParams, () => [folder('x', 'Acme', 'root'), folder('y', 'Acme', 'root')])),
		/multiple|ambiguous/i,
	);
	const c = context(pathParams, (p, o) =>
		o.method === 'GET' ? [] : folder('first', 'Acme', 'other'),
	);
	await assert.rejects(run(c), /parent|verify/i);
	assert.equal(c.calls.length, 2);
});
const upload = {
	resource: 'file',
	operation: 'upload',
	folderUid: 'root',
	binaryPropertyName: 'data',
};
const policy = (duplicatePolicy) => ({ ...upload, options: { duplicatePolicy } });
function transfer(p, o) {
	if (o.body?.action === 'create') return { uploadId: 'up', key: 'key' };
	if (o.body?.action === 'part') return { url: 'https://bucket.s3.amazonaws.com/part' };
	if (o.body?.action === 'complete') return { uid: o.body.fileUid || 'new', versionUid: 'v2' };
	throw Error('unexpected operation');
}
test('legacy upload never searches, skip reads beyond first page and never writes', async () => {
	const original = context(upload, transfer);
	assert.equal((await run(original))[0][0].json.uid, 'new');
	assert.equal(original.calls.length, 3);
	const c = context(policy('skip'), (p, o) =>
		p === '/files/doc'
			? file
			: o.qs.page === 2
				? [file]
				: Array.from({ length: 100 }, (_, i) => ({ ...file, uid: 'u' + i, name: 'other' + i })),
	);
	const [[{ json }]] = await run(c);
	assert.equal(json.skipped, true);
	assert.equal(json.uid, 'doc');
	assert(c.calls.every((o) => o.method === 'GET'));
});
test('version policy targets only one exact name, falls back to fresh upload on no match', async () => {
	for (const match of [true, false]) {
		const c = context(policy('version'), (p, o) =>
			p === '/folders/root/files'
				? match
					? [file]
					: []
				: p === '/files/doc'
					? file
					: transfer(p, o),
		);
		const [[{ json }]] = await run(c);
		assert.equal(json.uid, match ? 'doc' : 'new');
		for (const { body } of c.calls.filter((o) => ['create', 'complete'].includes(o.body?.action))) {
			assert.equal(body.fileUid, match ? 'doc' : undefined);
			assert.equal(body.folderUid, match ? undefined : 'root');
		}
	}
});
test('ambiguous, moved, or stale duplicate matches and unknown policies cannot cause writes', async () => {
	for (const [rows, details] of [
		[[file, { ...file, uid: 'other' }], file],
		[[file], { ...file, folderUid: 'other' }],
		[[file], { ...file, versionUid: 'changed' }],
		[[{ ...file, name: 'INVOICE.pdf' }], file],
	]) {
		const c = context(policy('version'), (p) => (p === '/files/doc' ? details : rows));
		await assert.rejects(run(c), /ambiguous|multiple|changed|verify|similar/i);
		assert(c.calls.every((o) => o.method === 'GET'));
	}
	const c = context(policy('typo'), transfer);
	await assert.rejects(run(c), /duplicate/i);
	assert.equal(c.calls.length, 0);
});
const approval = { event: 'fileApproved', recordUid: 'doc' };
const event = (id, event, type = 'file', data = {}) => ({
	id,
	uid: 'ev' + id,
	accountUid: 'acct',
	type,
	event,
	entityUid: 'doc',
	time: 1730000000,
	data,
});
test('only final approval emits the approved file version, once, without private audit content', async () => {
	const state = {};
	await poll(context(approval, () => [event(1, 'fileResolutionApproved')], state));
	const rows = [
		event(6, 'fileResolutionRejected'),
		event(5, 'fileResolutionResponseApproved'),
		event(4, 'taskAccept'),
		event(3, 'fileResolutionApproved', 'file', {
			versionUid: 'v1',
			resolutionUid: 'r1',
			text: 'private',
		}),
		event(2, 'fileResolutionNew'),
	];
	const [out] = await poll(context(approval, () => rows, state));
	assert.equal(out.length, 1);
	assert.equal(out[0].json.entityUid, 'doc');
	assert.equal(out[0].json.versionUid, 'v1');
	assert.equal(out[0].json.resolutionUid, 'r1');
	assert(!JSON.stringify(out).includes('private'));
	assert.equal(await poll(context(approval, () => rows, state)), null);
});
test('an incomplete final approval cannot advance a production checkpoint', async () => {
	const state = {};
	await poll(context(approval, () => [], state));
	const saved = structuredClone(state);
	await assert.rejects(
		poll(context(approval, () => [event(2, 'fileResolutionApproved')], state)),
		/approval/i,
	);
	assert.deepEqual(state, saved);
});
const update = { resource: 'metadata', operation: 'update', metadataUid: 'm', recordUid: 'doc' };
for (const [type, mode, input, expected] of [
	['string', 'text', 'Approved', 'Approved'],
	['integer', 'integer', 0, 0],
	['float', 'decimal', '0.100', '0.100'],
	['boolean', 'boolean', false, false],
	['date', 'date', '2028-02-29', '2028-02-29'],
	['datetime', 'dateTime', '2026-02-12T12:15:00+02:00', '2026-02-12T10:15:00'],
	['select', 'multiSelect', ['one', 'two'], ['one', 'two']],
]) {
	test('guided ' + mode + ' metadata validates, writes and verifies the typed value', async () => {
		let values = [];
		const c = context({ ...update, valueInput: mode, [mode + 'Value']: input }, (p, o) => {
			if (p === '/meta/m')
				return {
					uid: 'm',
					type,
					multiple: mode === 'multiSelect',
					options: [{ uid: 'one' }, { uid: 'two' }],
				};
			if (o.method === 'PUT') values = o.body.fields;
			return values;
		});
		const [[{ json }]] = await run(c);
		assert.deepEqual(values, [{ metaUid: 'm', value: expected }]);
		assert.equal(json.verified, true);
		assert.equal((await run(c))[0][0].json.changed, false);
		assert.equal(c.calls.filter((o) => o.method === 'PUT').length, 1);
	});
}
test('wrong control or invalid calendar day never writes', async () => {
	for (const mode of ['text', 'date']) {
		const c = context(
			{ ...update, valueInput: mode, dateValue: '2026-02-29', textValue: '2026-01-01' },
			() => ({ uid: 'm', type: 'date' }),
		);
		await assert.rejects(run(c), /date|field/i);
		assert(c.calls.every((o) => o.method === 'GET'));
	}
});
const form = { event: 'newFormRecord', formTypeUid: 'typeA', formFolderUid: 'root' };
const record = {
	type: 'dataItem',
	uid: 'doc',
	accountUid: 'acct',
	parentUid: 'root',
	dataItem: { uid: 'item', entityUid: 'doc', dataTypeUid: 'typeA', accountUid: 'acct' },
	meta: [{ metaUid: 'total', value: 42 }],
};
test('record fileNew never enters regular file workflows, eForms ignore files, edits and restores', async () => {
	const rows = [
		event(5, 'fileRestore', 'record'),
		event(4, 'fileEdit', 'record'),
		event(3, 'fileNew', 'record'),
		event(2, 'fileNew'),
	];
	const [files] = await poll(context({ event: 'newFile', mode: 'manual' }, () => rows));
	assert.deepEqual(
		files.map((x) => x.json.id),
		['ev2'],
	);
	const state = {};
	const [forms] = await poll(
		context({ ...form, mode: 'manual' }, (p) => (p === '/audit/accountLog' ? rows : record), state),
	);
	assert.deepEqual(
		forms.map((x) => x.json.id),
		['ev3'],
	);
	assert.equal(forms[0].json.dataItemUid, 'item');
	assert.equal(forms[0].json.dataTypeUid, 'typeA');
	assert.equal(forms[0].json.meta, undefined);
	assert.deepEqual(state, {});
});
test('form subscription filters records before preview limit and changes in template rebaseline', async () => {
	const state = {};
	const rows = [event(1, 'fileNew', 'record')];
	const respond = (p) => (p === '/audit/accountLog' ? rows : record);
	await poll(context(form, respond, state));
	rows.unshift(event(2, 'fileNew', 'record'));
	const saved = structuredClone(state);
	await assert.rejects(
		poll(
			context(form, (p) => (p === '/audit/accountLog' ? rows : { ...record, uid: 'wrong' }), state),
		),
		/record/i,
	);
	assert.deepEqual(state, saved);
	assert.equal((await poll(context(form, respond, state)))[0].length, 1);
	assert.equal(await poll(context(form, respond, state)), null);
	assert.equal(await poll(context({ ...form, formTypeUid: 'other' }, respond, state)), null);
	rows.unshift(event(3, 'fileNew', 'record'));
	assert.equal(await poll(context({ ...form, formTypeUid: 'other' }, respond, state)), null);
	assert.equal(
		await poll(context({ ...form, formFolderUid: 'other', mode: 'manual' }, respond)),
		null,
	);
});
test('read eForm fields by entity UID and reject unrelated entities', async () => {
	const p = { resource: 'form', operation: 'getRecord', recordUid: 'doc' };
	const c = context(p, () => record);
	const [[{ json }]] = await run(c);
	assert.deepEqual(json.meta, record.meta);
	assert.equal(c.calls[0].path, '/entities/doc');
	assert.match(c.calls[0].qs.expand, /meta/);
	await assert.rejects(run(context(p, () => ({ ...record, type: 'file' }))), /record/i);
});
test('n8n exposes only the selected typed editor, hides the previous JSON editor and offers a scoped folder check', () => {
	const d = new Folderit().description;
	for (const [params, want, hide] of [
		[{ ...update, valueInput: 'boolean' }, 'booleanValue', 'valueJson'],
		[check, 'folderUid', 'fileUid'],
		[pathParams, 'folderPath', 'name'],
	]) {
		const node = {
			name: 'Folderit',
			type: 'n8n-nodes-folderit.folderit',
			typeVersion: 1,
			position: [0, 0],
			parameters: params,
		};
		const visible = d.properties
			.filter((p) => NodeHelpers.displayParameter(params, p, node, d))
			.map((p) => p.name);
		assert(visible.includes(want), want);
		assert(!visible.includes(hide), hide);
	}
});
test('a different file in a version completion response is never reported as success or retried', async () => {
	const c = context(policy('version'), (p, o) =>
		p === '/folders/root/files'
			? [file]
			: p === '/files/doc'
				? file
				: o.body.action === 'complete'
					? { uid: 'other', versionUid: 'v2' }
					: transfer(p, o),
	);
	await assert.rejects(run(c), /check the destination|could not confirm/i);
	assert.deepEqual(
		c.calls.filter((o) => o.body).map((o) => o.body.action),
		['create', 'part', 'complete'],
	);
});
test('a missing form field expansion cannot be mistaken for an empty submission', async () => {
	await assert.rejects(
		run(
			context({ resource: 'form', operation: 'getRecord', recordUid: 'doc' }, () => ({
				...record,
				meta: undefined,
			})),
		),
		/fields|metadata/i,
	);
});
test('template selector excludes recycled and unrelated templates', async () => {
	const c = context({}, () => [
		{ uid: 'mine', accountUid: 'acct', name: 'Incident' },
		{ uid: 'old', accountUid: 'acct', name: 'Removed', deletedAt: 1 },
		{ uid: 'wrong', accountUid: 'elsewhere', name: 'Elsewhere' },
	]);
	const options = await new FolderitTrigger().methods.loadOptions.getFormTypes.call(c);
	assert.deepEqual(
		options.map((x) => x.value),
		['mine'],
	);
});
test('a manual eForm preview reads past ten nonmatching forms without disclosing their fields', async () => {
	const events = Array.from({ length: 12 }, (_, i) => ({
		...event(20 - i, 'fileNew', 'record'),
		entityUid: 'item' + i,
	}));
	const [out] = await poll(
		context({ ...form, mode: 'manual' }, (p) => {
			if (p === '/audit/accountLog') return events;
			const uid = p.split('/').pop();
			return {
				...record,
				uid,
				dataItem: {
					...record.dataItem,
					entityUid: uid,
					dataTypeUid: uid === 'item11' ? 'typeA' : 'other',
				},
			};
		}),
	);
	assert.deepEqual(
		out.map((i) => i.json.entityUid),
		['item11'],
	);
	assert.equal(out[0].json.meta, undefined);
});
test('a cross-account approval and a failed form lookup preserve the original cursor', async () => {
	for (const input of [approval, form]) {
		const state = {};
		await poll(context(input, () => [], state));
		const saved = structuredClone(state);
		const entry =
			input === form
				? event(1, 'fileNew', 'record')
				: {
						...event(1, 'fileResolutionApproved', 'file', { versionUid: 'v', resolutionUid: 'r' }),
						accountUid: 'other',
					};
		await assert.rejects(
			poll(
				context(
					input,
					(p) => {
						if (p === '/audit/accountLog') return [entry];
						throw new Error('inaccessible');
					},
					state,
				),
			),
		);
		assert.deepEqual(state, saved);
	}
});
test('native normalization preserves opt-in duplicate settings and existing JSON inputs', () => {
	const { Workflow } = require('n8n-workflow');
	for (const params of [
		policy('skip'),
		{ ...update, valueJson: '42' },
		{ ...update, valueInput: 'boolean', booleanValue: false },
		check,
		pathParams,
		form,
	]) {
		const type = params.event ? new FolderitTrigger() : new Folderit();
		const node = {
			name: 'N',
			id: 'n',
			position: [0, 0],
			type: 'n8n-nodes-folderit.' + type.description.name,
			typeVersion: 1,
			parameters: params,
		};
		const wf = new Workflow({
			nodes: [node],
			connections: {},
			active: false,
			nodeTypes: { getByNameAndVersion: () => type },
		});
		const normalized = wf.getNode('N').parameters;
		for (const [key, value] of Object.entries(params))
			assert.deepEqual(normalized[key], value, key);
		if (params.valueJson) assert.equal(normalized.valueInput, 'json');
	}
});
test('the first-read example is inactive and limits the request to one visible file', async () => {
	const example = require('../examples/first-read.json');
	assert.equal(example.active, false);
	assert.equal(
		example.nodes.some((n) => n.credentials || n.webhookId),
		false,
	);
	const action = example.nodes.find((n) => n.type === 'n8n-nodes-folderit.folderit');
	const c = context({ ...action.parameters, accountUid: 'acct', folderUid: 'root' }, () => [file]);
	const [[{ json }]] = await run(c);
	assert.equal(json.uid, 'doc');
	assert.deepEqual(
		c.calls.map((o) => [o.path, o.method, o.qs['per-page']]),
		[['/folders/root/files', 'GET', 1]],
	);
});
test('existing task notifications keep the target UID when the audit row is a record', async () => {
	const task = event(7, 'taskAccept', 'record', { targetEntityUid: 'target', uid: 'task7' });
	const result = await poll(
		context({ event: 'workflowEvent', mode: 'manual', recordUid: 'target' }, () => [task]),
	);
	assert.equal(result?.[0][0].json.entityUid, 'target');
});
test('a late folder creation failure never repeats a write or creates deeper levels', async () => {
	const c = context(pathParams, (p, o) => {
		if (o.method === 'GET') return [];
		if (o.body.name === 'Acme') return folder('first', 'Acme', 'root');
		throw Error('unconfirmed write');
	});
	await assert.rejects(run(c), /level 2/i);
	assert.deepEqual(
		c.calls.filter((o) => o.method === 'POST').map((o) => o.body.name),
		['Acme', '2026'],
	);
});
test('blank template and folder filters never broaden a previously scoped poll without a fresh baseline', async () => {
	const state = {};
	const rows = [event(1, 'fileNew', 'record')];
	const respond = (p) => (p === '/audit/accountLog' ? rows : record);
	await poll(context(form, respond, state));
	rows.unshift(event(2, 'fileNew', 'record'));
	const unfiltered = { event: 'newFormRecord' };
	assert.equal(await poll(context(unfiltered, respond, state)), null);
	rows.unshift(event(3, 'fileNew', 'record'));
	const [out] = await poll(context(unfiltered, respond, state));
	assert.deepEqual(
		out.map((i) => i.json.id),
		['ev3'],
	);
});

test('datetime JSON arrays use UTC seconds across day boundaries and accept nested field readback', async () => {
	const input = ['2026-12-27T00:01:02.000+02:00', '2026-12-31T23:59:59-01:00'];
	const wire = ['2026-12-26T22:01:02', '2027-01-01T00:59:59'];
	let writes = 0;
	const c = context({ ...update, valueInput: 'json', valueJson: input }, (p, o) => {
		if (p === '/meta/m') return { uid: 'm', type: 'datetime', multiple: true };
		if (o.method === 'PUT') {
			writes++;
			assert.deepEqual(o.body.fields[0].value, wire);
		}
		return writes ? wire.map((value) => ({ meta: { uid: 'm' }, value })) : [];
	});
	assert.equal((await run(c))[0][0].json.verified, true);
	assert.equal((await run(c))[0][0].json.changed, false);
	assert.equal(writes, 1);
});
test('datetime rejects loss of precision or invalid clock values before updating', async () => {
	for (const dateTimeValue of ['2026-12-27T12:30:45.123Z', '2026-12-27T24:00:00Z']) {
		const c = context({ ...update, valueInput: 'dateTime', dateTimeValue }, () => ({
			uid: 'm',
			type: 'datetime',
		}));
		await assert.rejects(run(c), /datetime/i);
		assert.equal(c.calls.length, 1);
	}
});
test('fixed-scale decimal readback ignores padding without rounding large values', async () => {
	const { verifyReadback } = require('../dist/nodes/Folderit/metadata');
	const def = { uid: 'm', type: 'float', decimalScale: 2 };
	assert.equal(verifyReadback('9007199254740993.1', ['9007199254740993.10'], def), true);
	assert.equal(verifyReadback('9007199254740993.1', ['9007199254740992.10'], def), false);
	assert.equal(
		verifyReadback(['12.5', '-0.0'], ['0.00', '12.50'], { ...def, multiple: true }),
		true,
	);
	let value = '12.50';
	const c = context({ ...update, valueInput: 'decimal', decimalValue: '12.5' }, (p, o) => {
		if (p === '/meta/m') return def;
		if (o.method === 'PUT') value = o.body.fields[0].value + '0';
		return [{ meta: { uid: 'm' }, value }];
	});
	assert.equal((await run(c))[0][0].json.changed, false);
	assert(!c.calls.some((o) => o.method === 'PUT'));
	value = '1.00';
	assert.equal((await run(c))[0][0].json.verified, true);
	assert.equal(c.calls.filter((o) => o.method === 'PUT').length, 1);
});
test('native HTTP codes survive error wrapping without leaking provider details', async () => {
	for (const httpCode of ['403', '422', '403 secret', '999']) {
		const c = context(check, () => {
			throw Object.assign(Error('secret'), { httpCode });
		});
		await assert.rejects(
			run(c),
			(e) =>
				!e.message.includes('secret') &&
				(['403', '422'].includes(httpCode)
					? e.message.includes('HTTP ' + httpCode)
					: !e.message.includes('HTTP')),
		);
	}
});

test('Metadata Changed emits eForm field events once, with the definition UID and no values', async () => {
	const state = {};
	const params = { event: 'metadataChanged', recordUid: 'doc' };
	const row = (n, name) =>
		event(n, name, 'record', {
			uid: 'fieldInstance',
			metaUid: 'definition',
			value: 'private',
		});
	await poll(context(params, () => [row(1, 'fileMetaNew')], state));
	const rows = [
		{ ...row(6, 'entityMetaValue'), entityUid: 'another' },
		row(5, 'entityMetaDelete'),
		row(4, 'entityMetaValue'),
		row(3, 'entityMetaNew'),
		row(2, 'fileMetaNew'),
		row(1, 'fileMetaNew'),
	];
	const [changes] = await poll(context(params, () => rows, state));
	assert.deepEqual(
		changes.map((x) => x.json.auditId),
		['2', '3', '4', '5'],
	);
	for (const { json } of changes) {
		assert.equal(json.entityUid, 'doc');
		assert.equal(json.metaUid, 'definition');
		assert(!JSON.stringify(json).includes('private'));
	}
	assert.equal(await poll(context(params, () => rows, state)), null);
});

const accepted = (id, uid) => ({
	...event(id, 'taskAccept', 'file', {
		uid,
		baseMethod: 10,
		customMethodUid: null,
		targetEntityUid: null,
		comment: 'private',
	}),
	time: 1730000000 + id,
});
const completeTask = (id, uid) => ({
	uid,
	accountUid: 'acct',
	entityUid: 'doc',
	methodValue: 'approval',
	baseMethodValue: 10,
	status: 'complete',
	fileVersionUid: 'major',
	fileVersion: { uid: 'reviewed', isAvailable: true },
	responseTime: new Date(accepted(id, uid).time * 1000).toISOString().slice(0, 19),
});
function approvalApi(rows, tasks, status = 'completed', outcome = 'success') {
	return (path, o) => {
		if (path === '/audit/accountLog') return rows;
		if (path === '/entities/doc')
			return {
				accountUid: 'acct',
				uid: 'doc',
				type: 'file',
				taskStatus: { approval: { status, outcome } },
			};
		if (path === '/entities/doc/tasks') {
			assert.equal(o.qs.expand, 'fileVersion');
			assert(!o.qs.fields.includes('email'));
			return tasks.slice((o.qs.page - 1) * 100, o.qs.page * 100);
		}
		throw Error('unexpected path ' + path);
	};
}
test('parallel approvals require final success, emit the exact reviewed version once and resume safely', async () => {
	const state = {};
	await poll(context(approval, () => [], state));
	const first = accepted(1, 'one'),
		last = accepted(2, 'two');
	const done = [completeTask(1, 'one'), completeTask(2, 'two')];
	assert.equal(
		await poll(
			context(approval, approvalApi([first], done.slice(0, 1), 'active', 'pending'), state),
		),
		null,
	);
	const live = approvalApi([last, first], done);
	const [out] = await poll(context(approval, live, state));
	assert.equal(out.length, 1);
	assert.equal(out[0].json.id, 'ev2');
	assert.equal(out[0].json.versionUid, 'reviewed');
	assert.equal(out[0].json.taskUid, 'two');
	assert(!JSON.stringify(out).includes('private'));
	assert.equal(await poll(context(approval, live, state)), null);
});
test('two accepts between polls yield only the latest verified decision, even on page two', async () => {
	const rows = [accepted(2, 'two'), accepted(1, 'one')];
	const tasks = Array.from({ length: 99 }, (_, i) => ({
		...completeTask(1, 'other' + i),
		methodValue: 'acknowl',
		baseMethodValue: 40,
	}));
	tasks.push(completeTask(1, 'one'), completeTask(2, 'two'));
	const c = context({ ...approval, mode: 'manual' }, approvalApi(rows, tasks));
	const [out] = await poll(c);
	assert.deepEqual(
		out.map((i) => i.json.taskUid),
		['two'],
	);
	assert.equal(c.calls.filter((x) => x.path.endsWith('/tasks')).length, 2);
});
test('unrelated, failed and superseded responses never prove file approval', async () => {
	const manual = { ...approval, mode: 'manual' };
	for (const row of [
		event(1, 'taskAccept', 'record', { baseMethod: 10 }),
		event(1, 'taskAccept', 'file', { baseMethod: 40 }),
		event(1, 'taskAccept', 'file', { baseMethod: 10, customMethodUid: 'custom' }),
		{ ...accepted(1, 'one'), entityUid: 'other' },
	]) {
		const c = context(manual, () => [row]);
		assert.equal(await poll(c), null);
		assert.equal(c.calls.length, 1);
	}
	const rows = [accepted(1, 'one')],
		tasks = [completeTask(1, 'one'), completeTask(2, 'two')];
	assert.equal(await poll(context(manual, approvalApi(rows, tasks, 'completed', 'failure'))), null);
	assert.equal(await poll(context(manual, approvalApi(rows, tasks))), null);
});
test('unverified approval identities and ambiguous versions preserve the checkpoint', async () => {
	for (const patch of [
		{ accountUid: 'wrong' },
		{ entityUid: 'wrong' },
		{ fileVersion: null },
		{ fileVersion: { uid: 'v', isAvailable: false } },
		{ uid: 'missing' },
		{ responseTime: null },
		{ status: 'active' },
	]) {
		const state = {};
		await poll(context(approval, () => [], state));
		const saved = structuredClone(state);
		const api = approvalApi([accepted(2, 'two')], [{ ...completeTask(2, 'two'), ...patch }]);
		await assert.rejects(poll(context(approval, api, state)), /approval/i);
		assert.deepEqual(state, saved);
	}
});
test('same-second responses use audit ordering and handle a second response arriving during lookup', async () => {
	const p = { ...approval, mode: 'manual' };
	const rows = [accepted(2, 'two'), { ...accepted(1, 'one'), time: accepted(2, 'two').time }];
	const tasks = [completeTask(2, 'one'), completeTask(2, 'two')];
	const api = approvalApi(rows, tasks);
	const [out] = await poll(context(p, api));
	assert.deepEqual(
		out.map((i) => i.json.taskUid),
		['two'],
	);
	let first = true;
	const race = context(p, (path, o) => {
		if (path === '/audit/accountLog' && first) {
			first = false;
			return rows.slice(1);
		}
		return api(path, o);
	});
	await assert.rejects(poll(race), /simultaneous approvals/);
});
test('mixed reviewed minors cannot be treated as a single approved version', async () => {
	const tasks = [
		{ ...completeTask(1, 'one'), fileVersion: { uid: 'other', isAvailable: true } },
		completeTask(2, 'two'),
	];
	await assert.rejects(
		poll(context({ ...approval, mode: 'manual' }, approvalApi([accepted(2, 'two')], tasks))),
		/approval/i,
	);
});
