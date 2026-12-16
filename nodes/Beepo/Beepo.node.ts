import type {
	IDataObject,
	IExecuteFunctions,
	INodeExecutionData,
	INodeProperties,
	INodeType,
	INodeTypeDescription,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError, NodeConnectionTypes, NodeOperationError } from 'n8n-workflow';

import { beepoApiRequest, coerceValue, parseJsonParameter } from './GenericFunctions';

const show = (resource: string, operation: string[]) => ({
	show: { resource: [resource], operation },
});

const listFields = (resource: string): INodeProperties[] => [
	{
		displayName: 'Limit',
		name: 'limit',
		type: 'number',
		typeOptions: { minValue: 1, maxValue: 100 },
		default: 50,
		description: 'Max number of results to return',
		displayOptions: show(resource, ['getAll']),
	},
];

export class Beepo implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Beepo',
		name: 'beepo',
		icon: { light: 'file:../../icons/beepo.svg', dark: 'file:../../icons/beepo.dark.svg' },
		group: ['output'],
		version: 1,
		subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
		description: 'Send events to your phone with Beepo',
		defaults: { name: 'Beepo' },
		usableAsTool: true,
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		credentials: [{ name: 'beepoApi', required: true }],
		properties: [
			{
				displayName: 'Resource',
				name: 'resource',
				type: 'options',
				noDataExpression: true,
				options: [
					{ name: 'Button Press', value: 'action' },
					{ name: 'Chat', value: 'chat' },
					{ name: 'Event', value: 'event' },
					{ name: 'Reply', value: 'reply' },
				],
				default: 'event',
			},

			// ---------------- Event ----------------
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: { show: { resource: ['event'] } },
				options: [
					{
						name: 'Send',
						value: 'send',
						description: 'Send an event to your phone as a card',
						action: 'Send an event',
					},
					{
						name: 'Get Many',
						value: 'getAll',
						description: "Get the latest events in the source's chat",
						action: 'Get many events',
					},
				],
				default: 'send',
			},
			{
				displayName: 'Title',
				name: 'title',
				type: 'string',
				required: true,
				default: '',
				placeholder: 'Payment failed for #1042',
				description: 'What happened, up to 120 characters',
				displayOptions: show('event', ['send']),
			},
			{
				displayName: 'Data',
				name: 'dataFields',
				type: 'fixedCollection',
				typeOptions: { multipleValues: true },
				placeholder: 'Add Field',
				default: {},
				description:
					'Fields shown on the card (2 to 4 read best). Numbers stay numbers, so live counters can add them up.',
				displayOptions: show('event', ['send']),
				options: [
					{
						displayName: 'Field',
						name: 'field',
						values: [
							{ displayName: 'Name', name: 'name', type: 'string', default: '' },
							{ displayName: 'Value', name: 'value', type: 'string', default: '' },
						],
					},
				],
			},
			{
				displayName: 'Buttons',
				name: 'buttons',
				type: 'fixedCollection',
				typeOptions: { multipleValues: true, multipleValueButtonText: 'Add Button' },
				placeholder: 'Add Button',
				default: {},
				description:
					'Up to 3 buttons on the card. A press starts a Beepo Trigger set to Button Pressed, or calls the button URL.',
				displayOptions: show('event', ['send']),
				options: [
					{
						displayName: 'Button',
						name: 'button',
						values: [
							{
								displayName: 'Ask to Confirm',
								name: 'confirm',
								type: 'boolean',
								default: false,
								description: "Whether to ask 'Are you sure?' before the press is sent",
							},
							{
								displayName: 'ID',
								name: 'id',
								type: 'string',
								default: '',
								placeholder: 'approve',
								description: 'Sent back on press, so the workflow knows which button it was',
							},
							{
								displayName: 'Label',
								name: 'label',
								type: 'string',
								default: '',
								placeholder: 'Approve',
							},
							{
								displayName: 'Payload (JSON)',
								name: 'payload',
								type: 'json',
								default: '',
								description: 'Sent back with the press, up to 4 KB',
							},
							{
								displayName: 'Style',
								name: 'style',
								type: 'options',
								options: [
									{
										name: 'Default',
										value: 'default',
									},
									{
										name: 'Primary',
										value: 'primary',
									},
									{
										name: 'Danger',
										value: 'danger',
									},
								],
								default: 'default',
							},
							{
								displayName: 'URL',
								name: 'url',
								type: 'string',
								default: '',
								description:
									"Optional. Where Beepo POSTs the press. Leave empty to use a Beepo Trigger or the source's action URL. To resume a Wait node, use the execution's resume URL.",
							},
						],
					},
				],
			},
			{
				displayName: 'Additional Fields',
				name: 'additionalFields',
				type: 'collection',
				placeholder: 'Add Field',
				default: {},
				displayOptions: show('event', ['send']),
				options: [
					{
						displayName: 'Data (JSON)',
						name: 'dataJson',
						type: 'json',
						default: '',
						description: 'Card fields as a JSON object. Merged with the Data fields above.',
					},
					{
						displayName: 'Environment',
						name: 'environment',
						type: 'string',
						default: '',
						placeholder: 'production',
						description: "A chip shows on the card when it isn't production",
					},
					{
						displayName: 'Event Name',
						name: 'event',
						type: 'string',
						default: '',
						placeholder: 'payment.failed',
						description:
							'A dotted name used for muting and counters, like user.signup. Defaults to notification.',
					},
					{
						displayName: 'Group',
						name: 'group',
						type: 'string',
						default: '',
						placeholder: 'order-1042',
						description: 'Events with the same group fold into one card',
					},
					{
						displayName: 'Idempotency Key',
						name: 'idempotencyKey',
						type: 'string',
						default: '',
						description:
							'Any unique string. Beepo delivers an event with the same key only once, so retries are safe.',
					},
					{
						displayName: 'Image URL',
						name: 'image',
						type: 'string',
						default: '',
						description: 'An https:// image shown on the card',
					},
					{
						displayName: 'Link',
						name: 'url',
						type: 'string',
						default: '',
						description: "An https:// link opened by the card's Open button",
					},
					{
						displayName: 'Message',
						name: 'message',
						type: 'string',
						typeOptions: { rows: 4 },
						default: '',
						description: 'Up to 4096 characters. Supports **bold**, _italic_, `code` and links.',
					},
					{
						displayName: 'Priority',
						name: 'priority',
						type: 'options',
						options: [
							{ name: 'Low', value: 'low' },
							{ name: 'Normal', value: 'normal' },
							{ name: 'High', value: 'high', description: 'For things that need action' },
						],
						default: 'normal',
					},
					{
						displayName: 'Release',
						name: 'release',
						type: 'string',
						default: '',
						description: 'A version or commit, up to 32 characters',
					},
					{
						displayName: 'Repeat Every (Minutes)',
						name: 'repeatEvery',
						type: 'number',
						typeOptions: { minValue: 1, maxValue: 1440 },
						default: 10,
						description:
							'High priority only. Push again every this many minutes until someone presses a button, claims, replies or opens the chat.',
					},
					{
						displayName: 'Repeat Times',
						name: 'repeatMax',
						type: 'number',
						typeOptions: { minValue: 1, maxValue: 10 },
						default: 3,
						description: 'High priority only. How many more pushes at most, with Repeat Every set.',
					},
					{
						displayName: 'Status',
						name: 'status',
						type: 'options',
						options: [
							{ name: 'Success', value: 'success', description: 'Green, like a resolved incident or a finished run' },
							{ name: 'Warning', value: 'warning', description: 'Amber' },
							{ name: 'Error', value: 'error', description: 'Red' },
							{ name: 'Info', value: 'info', description: 'Blue' },
						],
						default: 'success',
						description:
							"The card's color, separate from Priority. A success without a priority arrives quietly; with the same Group as an alert it shows the group as resolved.",
					},
					{
						displayName: 'Topic',
						name: 'topic',
						type: 'string',
						default: '',
						placeholder: 'payments',
						description: 'Routes events by subject across apps, in lowercase',
					},
				],
			},
			...listFields('event'),

			// ---------------- Button presses ----------------
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: { show: { resource: ['action'] } },
				options: [
					{
						name: 'Get Many',
						value: 'getAll',
						description: "Get the latest button presses on this source's events",
						action: 'Get many button presses',
					},
				],
				default: 'getAll',
			},
			...listFields('action'),

			// ---------------- Replies ----------------
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: { show: { resource: ['reply'] } },
				options: [
					{
						name: 'Get Many',
						value: 'getAll',
						description: "Get the latest messages and replies in the source's chat",
						action: 'Get many replies',
					},
				],
				default: 'getAll',
			},
			...listFields('reply'),

			// ---------------- Chat ----------------
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: { show: { resource: ['chat'] } },
				options: [
					{
						name: 'Get',
						value: 'get',
						description: 'Get the source and the chat it posts to',
						action: 'Get the chat',
					},
					{
						name: 'Update',
						value: 'update',
						description: "Change the name or icon of the source's chat",
						action: 'Update the chat',
					},
				],
				default: 'update',
			},
			{
				displayName: 'Update Fields',
				name: 'updateFields',
				type: 'collection',
				placeholder: 'Add Field',
				default: {},
				displayOptions: show('chat', ['update']),
				options: [
					{
						displayName: 'Name',
						name: 'name',
						type: 'string',
						default: '',
						description: 'Chat name, 1 to 60 characters',
					},
					{
						displayName: 'Icon',
						name: 'icon',
						type: 'string',
						default: '',
						placeholder: '🚀',
						description:
							'One emoji, a preset (cart, card, user, rocket, alert, box, mail, chart, bell, code, calendar, heart) or an https:// image URL',
					},
				],
			},
		],
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];

		for (let i = 0; i < items.length; i++) {
			try {
				const resource = this.getNodeParameter('resource', i) as string;
				const operation = this.getNodeParameter('operation', i) as string;

				if (resource === 'event' && operation === 'send') {
					const response = await sendEvent.call(this, i);
					returnData.push({ json: response, pairedItem: { item: i } });
				} else if (operation === 'getAll') {
					const limit = this.getNodeParameter('limit', i) as number;
					const path = { event: '/v1/events', action: '/v1/actions', reply: '/v1/replies' }[
						resource
					];
					if (!path) throw new NodeOperationError(this.getNode(), `Unknown resource ${resource}`);
					const response = await beepoApiRequest.call(this, 'GET', path, undefined, { limit });
					const list = (
						Array.isArray(response) ? response : (response.items ?? [])
					) as IDataObject[];
					for (const item of list) returnData.push({ json: item, pairedItem: { item: i } });
				} else if (resource === 'chat' && operation === 'get') {
					const response = await beepoApiRequest.call(this, 'GET', '/v1/me');
					returnData.push({ json: response, pairedItem: { item: i } });
				} else if (resource === 'chat' && operation === 'update') {
					const fields = this.getNodeParameter('updateFields', i) as IDataObject;
					const body: IDataObject = {};
					if (fields.name) body.name = fields.name;
					if (fields.icon) body.icon = fields.icon;
					if (Object.keys(body).length === 0) {
						throw new NodeOperationError(this.getNode(), 'Add a Name or an Icon to update', {
							itemIndex: i,
						});
					}
					const response = await beepoApiRequest.call(this, 'PATCH', '/v1/chat', body);
					returnData.push({ json: response, pairedItem: { item: i } });
				} else {
					throw new NodeOperationError(this.getNode(), `Unknown operation ${operation}`, {
						itemIndex: i,
					});
				}
			} catch (error) {
				if (this.continueOnFail()) {
					returnData.push({ json: { error: (error as Error).message }, pairedItem: { item: i } });
					continue;
				}
				if (error instanceof NodeApiError) {
					throw new NodeApiError(this.getNode(), error as unknown as JsonObject, { itemIndex: i });
				}
				throw new NodeOperationError(this.getNode(), error as Error, { itemIndex: i });
			}
		}

		return [returnData];
	}
}

async function sendEvent(this: IExecuteFunctions, i: number): Promise<IDataObject> {
	const title = this.getNodeParameter('title', i) as string;
	const extra = this.getNodeParameter('additionalFields', i) as IDataObject;
	const dataFields = this.getNodeParameter('dataFields.field', i, []) as Array<{
		name: string;
		value: string;
	}>;
	const buttons = this.getNodeParameter('buttons.button', i, []) as Array<{
		id: string;
		label: string;
		style?: string;
		confirm?: boolean;
		payload?: string | IDataObject;
		url?: string;
	}>;

	const body: IDataObject = { title };
	for (const key of [
		'event',
		'message',
		'priority',
		'status',
		'topic',
		'group',
		'url',
		'image',
		'environment',
		'release',
	]) {
		if (extra[key] !== undefined && extra[key] !== '') body[key] = extra[key];
	}
	if (extra.repeatEvery !== undefined && extra.repeatEvery !== '') {
		if (body.priority !== 'high') {
			throw new NodeOperationError(this.getNode(), 'Repeat Every needs Priority set to High', {
				itemIndex: i,
			});
		}
		body.repeat = {
			every: `${Number(extra.repeatEvery)}m`,
			...(extra.repeatMax !== undefined && extra.repeatMax !== '' ? { max: Number(extra.repeatMax) } : {}),
		};
	}

	const data: IDataObject = { ...parseJsonParameter(extra.dataJson, 'Data (JSON)') };
	for (const f of dataFields) if (f.name) data[f.name] = coerceValue(String(f.value ?? ''));
	if (Object.keys(data).length > 0) body.data = data;

	if (buttons.length > 3) {
		throw new NodeOperationError(this.getNode(), 'A card can have at most 3 buttons', {
			itemIndex: i,
		});
	}
	if (buttons.length > 0) {
		body.actions = buttons.map((b, n) => {
			if (!b.label) {
				throw new NodeOperationError(this.getNode(), `Button ${n + 1} needs a label`, {
					itemIndex: i,
				});
			}
			const action: IDataObject = {
				id:
					b.id ||
					b.label
						.toLowerCase()
						.replace(/[^a-z0-9]+/g, '-')
						.replace(/^-|-$/g, '') ||
					`button-${n + 1}`,
				label: b.label,
			};
			if (b.style && b.style !== 'default') action.style = b.style;
			if (b.confirm) action.confirm = true;
			const payload = parseJsonParameter(b.payload, `Button ${n + 1} payload`);
			if (Object.keys(payload).length > 0) action.payload = payload;
			if (b.url) action.url = b.url;
			return action;
		});
	}

	const headers: Record<string, string> = {};
	if (extra.idempotencyKey) headers['Idempotency-Key'] = String(extra.idempotencyKey);
	return await beepoApiRequest.call(this, 'POST', '/v1/events', body, undefined, headers);
}
