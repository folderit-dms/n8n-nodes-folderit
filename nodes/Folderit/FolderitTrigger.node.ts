import type { INodeType, INodeTypeDescription, IPollFunctions } from 'n8n-workflow';
import { NodeConnectionTypes } from 'n8n-workflow';
import { loadOptions } from './discovery';
import { getFormTypes } from './forms';
import { pollEvents } from './polling';
import { connectionProperty, connectionMigrationNotice } from './api';
export class FolderitTrigger implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Folderit Trigger',
		name: 'folderitTrigger',
		icon: { light: 'file:folderit.svg', dark: 'file:folderit.svg' },
		group: ['trigger'],
		version: 1,
		subtitle: '={{$parameter["event"]}}',
		description: 'Start workflows on document, approval, eForm and task events',
		defaults: { name: 'Folderit Trigger' },
		polling: true,
		inputs: [],
		outputs: [NodeConnectionTypes.Main],
		credentials: [
			{
				name: 'folderitOAuth2Api',
				required: true,
				displayOptions: { show: { authentication: ['folderitOAuth2Api'] } },
			},
			{
				name: 'folderitConnectionOAuth2Api',
				required: true,
				displayOptions: { show: { authentication: ['folderitConnectionOAuth2Api'] } },
			},
		],
		properties: [
			connectionProperty,
			connectionMigrationNotice,
			{
				displayName: 'Account Name or ID',
				name: 'accountUid',
				type: 'options',
				typeOptions: { loadOptionsMethod: 'getAccounts' },
				default: '',
				description:
					'Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>',
			},
			{
				displayName: 'Event',
				name: 'event',
				type: 'options',
				default: 'newFile',
				required: true,
				options: [
					{
						name: 'File Approved',
						value: 'fileApproved',
						description: 'A final file approval linked to a specific version',
					},
					{ name: 'Metadata Changed', value: 'metadataChanged' },
					{
						name: 'New eForm Record',
						value: 'newFormRecord',
						description: 'A new eForm record was created',
					},
					{ name: 'New File', value: 'newFile' },
					{ name: 'New File Version', value: 'newVersion' },
					{ name: 'New Folder', value: 'newFolder' },
					{ name: 'Record Changed', value: 'recordChanged' },
					{ name: 'Workflow Task Event', value: 'workflowEvent' },
				],
			},
			{
				displayName: 'Form Template Name or ID',
				name: 'formTypeUid',
				type: 'options',
				default: '',
				displayOptions: { show: { event: ['newFormRecord'] } },
				typeOptions: { loadOptionsMethod: 'getFormTypes', loadOptionsDependsOn: ['accountUid'] },
				description:
					'Leave blank for all templates. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
			},
			{
				displayName: 'Parent Folder Name or ID',
				name: 'formFolderUid',
				type: 'options',
				default: '',
				displayOptions: { show: { event: ['newFormRecord'] } },
				typeOptions: { loadOptionsMethod: 'getFolders', loadOptionsDependsOn: ['accountUid'] },
				description:
					'Match the current direct parent. Leave blank for all folders. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
			},
			{
				displayName:
					'Use versionUid from this event in File → Download → Options to fetch the approved version. A separate workflow may still be in progress.',
				name: 'approvalNotice',
				type: 'notice',
				default: '',
				displayOptions: { show: { event: ['fileApproved'] } },
			},
			{
				displayName: 'Record UID',
				name: 'recordUid',
				type: 'string',
				default: '',
				description:
					'Optional exact file, folder or eForm record UID. Leave blank to watch permitted account events.',
			},
			{
				displayName:
					'Activation watches new events from that point onward. Manual testing previews up to 10 recent matching events. Poll at least hourly; interruptions over 23 hours require reconciliation.',
				name: 'pollingNotice',
				type: 'notice',
				default: '',
			},
		],
	};
	methods = {
		loadOptions: {
			getAccounts: loadOptions.getAccounts,
			getFolders: loadOptions.getFolders,
			getFormTypes,
		},
	};
	async poll(this: IPollFunctions) {
		return pollEvents(this);
	}
}
