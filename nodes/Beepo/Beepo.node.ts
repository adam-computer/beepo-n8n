import type {
	IDataObject,
	IExecuteFunctions,
	INodeExecutionData,
	INodeProperties,
	INodeType,
	INodeTypeDescription,
	IWebhookDescription,
	IWebhookFunctions,
	IWebhookResponseData,
	JsonObject,
} from 'n8n-workflow';
import {
	NodeApiError,
	NodeConnectionTypes,
	NodeOperationError,
	SEND_AND_WAIT_OPERATION,
} from 'n8n-workflow';

import {
	beepoApiRequest,
	coerceValue,
	parseJsonParameter,
	verifyBeepoSignature,
} from './GenericFunctions';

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

/** Send and Wait: the first tap on the ask resumes the execution at this node's signed resume URL. */
const sendAndWaitWebhooks: IWebhookDescription[] = [
	{
		name: 'default',
		httpMethod: 'POST',
		responseMode: 'onReceived',
		responseData: '',
		path: '={{ $nodeId }}',
		restartWebhook: true,
		isFullPath: true,
	},
];

const showWait = show('event', [SEND_AND_WAIT_OPERATION]);

const sendAndWaitProperties: INodeProperties[] = [
	{
		displayName: 'Message',
		name: 'message',
		type: 'string',
		typeOptions: { rows: 4 },
		default: '',
		description: 'Up to 4096 characters. Supports **bold**, _italic_, `code` and links.',
		displayOptions: showWait,
	},
	{
		displayName: 'Buttons',
		name: 'approvalButtons',
		type: 'fixedCollection',
		typeOptions: { multipleValues: true, multipleValueButtonText: 'Add Button' },
		placeholder: 'Add Button',
		default: {
			button: [
				{ id: 'approve', label: 'Approve', style: 'primary', confirm: false },
				{ id: 'reject', label: 'Reject', style: 'danger', confirm: false },
			],
		},
		description:
			'Up to 3 buttons. The first tap resumes the workflow. The first button counts as approved.',
		displayOptions: showWait,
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
						description: "Whether to ask 'Are you sure?' before the tap is sent",
					},
					{
						displayName: 'ID',
						name: 'id',
						type: 'string',
						default: '',
						placeholder: 'approve',
						description: 'Returned as action_id, so the workflow knows which button it was',
					},
					{
						displayName: 'Label',
						name: 'label',
						type: 'string',
						default: '',
						placeholder: 'Approve',
					},
					{
						displayName: 'Style',
						name: 'style',
						type: 'options',
						options: [
							{ name: 'Default', value: 'default' },
							{ name: 'Primary', value: 'primary' },
							{ name: 'Danger', value: 'danger' },
						],
						default: 'default',
					},
				],
			},
		],
	},
	{
		displayName: 'Options',
		name: 'waitOptions',
		type: 'collection',
		placeholder: 'Add Option',
		default: {},
		displayOptions: showWait,
		options: [
			{
				displayName: 'Data (JSON)',
				name: 'dataJson',
				type: 'json',
				default: '',
				description: 'Card fields as a JSON object',
			},
			{
				displayName: 'Group',
				name: 'group',
				type: 'string',
				default: '',
				placeholder: 'order-1042',
				description: 'Puts the card in this group',
			},
			{
				displayName: 'Limit Wait Time (Minutes)',
				name: 'limitWaitMinutes',
				type: 'number',
				typeOptions: { minValue: 1, maxValue: 1440 },
				default: 1440,
				description:
					'After this the buttons stop working and the workflow carries on without an answer. At most 24 hours.',
			},
			{
				displayName: 'Link',
				name: 'url',
				type: 'string',
				default: '',
				description: "An https:// link opened by the card's Open button",
			},
			{
				displayName: 'Priority',
				name: 'priority',
				type: 'options',
				options: [
					{ name: 'Normal', value: 'normal' },
					{ name: 'High', value: 'high' },
				],
				default: 'high',
			},
		],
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
		webhooks: sendAndWaitWebhooks,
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
						name: 'Send and Wait for Response',
						value: SEND_AND_WAIT_OPERATION,
						description: 'Send a card with buttons and pause until someone taps one',
						action: 'Send an event and wait for a tap',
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
				displayOptions: show('event', ['send', SEND_AND_WAIT_OPERATION]),
			},
			...sendAndWaitProperties,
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
							{
								name: 'Success',
								value: 'success',
								description: 'Green, like a resolved incident or a finished run',
							},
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

	async webhook(this: IWebhookFunctions): Promise<IWebhookResponseData> {
		return await sendAndWaitWebhook.call(this);
	}

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const resource0 = this.getNodeParameter('resource', 0) as string;
		const operation0 = this.getNodeParameter('operation', 0) as string;
		if (resource0 === 'event' && operation0 === SEND_AND_WAIT_OPERATION) {
			return await sendAndWait.call(this);
		}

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
			...(extra.repeatMax !== undefined && extra.repeatMax !== ''
				? { max: Number(extra.repeatMax) }
				: {}),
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

type WaitButton = { id?: string; label: string; style?: string; confirm?: boolean };

const DEFAULT_WAIT_BUTTONS: WaitButton[] = [
	{ id: 'approve', label: 'Approve', style: 'primary' },
	{ id: 'reject', label: 'Reject', style: 'danger' },
];

const buttonId = (b: WaitButton, n: number) =>
	b.id ||
	b.label
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-|-$/g, '') ||
	`button-${n + 1}`;

/**
 * Send and Wait: posts an ask (POST /v1/asks) whose callback is this node's signed resume URL, then puts
 * the execution to wait. The first tap resumes it (see sendAndWaitWebhook); the ask and the wait end
 * together, so later taps are refused on the phone. Uses the first item, like n8n's own Send and Wait.
 */
async function sendAndWait(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
	const title = this.getNodeParameter('title', 0) as string;
	const message = this.getNodeParameter('message', 0, '') as string;
	const options = this.getNodeParameter('waitOptions', 0, {}) as IDataObject;
	const configured = this.getNodeParameter('approvalButtons.button', 0, []) as WaitButton[];
	const buttons = configured.length > 0 ? configured : DEFAULT_WAIT_BUTTONS;
	if (buttons.length > 3) {
		throw new NodeOperationError(this.getNode(), 'A card can have at most 3 buttons');
	}
	const minutes = Math.min(1440, Math.max(1, Number(options.limitWaitMinutes ?? 1440)));
	const callbackUrl = this.getSignedResumeUrl();
	if (!callbackUrl.startsWith('https://')) {
		throw new NodeOperationError(
			this.getNode(),
			'Send and Wait needs n8n to be reachable over https',
			{
				description: `Beepo sends the tap to this execution's resume URL, which is ${callbackUrl.split('?')[0]}. Set WEBHOOK_URL to your public https address, or use n8n Cloud.`,
			},
		);
	}

	const body: IDataObject = {
		title,
		priority: options.priority ?? 'high',
		callback_url: callbackUrl,
		expires_in: minutes,
		actions: buttons.map((b, n) => {
			if (!b.label) throw new NodeOperationError(this.getNode(), `Button ${n + 1} needs a label`);
			const action: IDataObject = { id: buttonId(b, n), label: b.label };
			if (b.style && b.style !== 'default') action.style = b.style;
			if (b.confirm) action.confirm = true;
			return action;
		}),
	};
	if (message) body.message = message;
	if (options.group) body.group = options.group;
	if (options.url) body.url = options.url;
	const data = parseJsonParameter(options.dataJson, 'Data (JSON)');
	if (Object.keys(data).length > 0) body.data = data;

	try {
		await beepoApiRequest.call(this, 'POST', '/v1/asks', body);
	} catch (error) {
		if (this.continueOnFail()) return [[{ json: { error: (error as Error).message } }]];
		throw new NodeApiError(this.getNode(), error as JsonObject);
	}
	await this.putExecutionToWait(new Date(Date.now() + minutes * 60_000));
	return [this.getInputData()];
}

/** The tap on a Send and Wait card: Beepo POSTs the signed press to the resume URL. */
async function sendAndWaitWebhook(this: IWebhookFunctions): Promise<IWebhookResponseData> {
	const credentials = await this.getCredentials('beepoApi');
	const secret = String(credentials.signingSecret ?? '');
	if (secret) {
		const req = this.getRequestObject();
		const raw = (req as unknown as { rawBody?: Buffer }).rawBody;
		const rawBody = raw ? raw.toString('utf8') : JSON.stringify(req.body);
		const header = this.getHeaderData()['x-beepo-signature'] as string | undefined;
		if (!verifyBeepoSignature(rawBody, header, secret)) {
			this.getResponseObject().status(401).json({ error: 'bad signature' });
			return { noWebhookResponse: true };
		}
	}
	const press = this.getBodyData();
	const configured = this.getNodeParameter('approvalButtons.button', []) as WaitButton[];
	const buttons = configured.length > 0 ? configured : DEFAULT_WAIT_BUTTONS;
	const actionId = String(press.action_id ?? '');
	return {
		webhookResponse: { ok: true },
		workflowData: [
			[
				{
					json: {
						data: {
							approved: actionId === buttonId(buttons[0], 0),
							action_id: actionId,
							label: press.label ?? null,
							user_name: press.user_name ?? null,
							user_id: press.user_id ?? null,
							event_id: press.event_id ?? null,
							respondedAt: press.created_at ?? new Date().toISOString(),
						},
					},
				},
			],
		],
	};
}
