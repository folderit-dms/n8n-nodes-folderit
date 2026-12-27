import type { IDataObject, ILoadOptionsFunctions, INodePropertyOptions } from 'n8n-workflow';
import { UserError } from 'n8n-workflow';
import type { Context } from './api';
import { request, resolveAccount, validateUid } from './api';
import { paged } from './control';

export async function getFormTypes(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
	const account = await resolveAccount(this, this.getNodeParameter('accountUid'));
	const forms = await paged(this, account, '/data-types', 10000, 'name,uid');
	return forms
		.filter((form) => form.accountUid === account && form.deletedAt == null)
		.map((form) => ({
			name: `${form.name} (${form.uid})`,
			value: validateUid(String(form.uid)),
		}));
}

// The audit record points at an entity. Read the nested data item UID separately even when both UIDs match.
export async function getFormRecord(
	context: Context,
	account: string,
	entityUid: string,
	includeFields: boolean,
): Promise<IDataObject> {
	const entity = await request(
		context,
		account,
		'GET',
		'/entities/' + validateUid(entityUid),
		undefined,
		{ expand: includeFields ? 'dataItem,meta' : 'dataItem' },
	);
	const item = entity?.dataItem;
	if (
		entity?.type !== 'dataItem' ||
		entity.uid !== entityUid ||
		entity.accountUid !== account ||
		entity.deletedAt != null ||
		!item ||
		item.entityUid !== entityUid ||
		item.accountUid !== account ||
		typeof item.uid !== 'string' ||
		typeof item.dataTypeUid !== 'string'
	)
		throw new UserError(
			'Could not verify the eForm record. Check the record UID, account and access before continuing.',
		);
	if (includeFields && !Array.isArray(entity.meta))
		throw new UserError(
			'Folderit did not return the requested eForm fields. Check metadata read access.',
		);
	return {
		entityUid,
		dataItemUid: validateUid(item.uid),
		dataTypeUid: validateUid(item.dataTypeUid),
		folderUid: validateUid(entity.parentUid),
		...(includeFields
			? {
					name: entity.name,
					meta: entity.meta,
					createdAt: entity.createdAt,
					updatedAt: entity.updatedAt,
				}
			: {}),
	};
}
