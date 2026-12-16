import type { INodeProperties } from 'n8n-workflow';

// Endpoints: https://docs.2checkout.com/api-reference/reference/order.md
//   GET /orders/{OrderReference}/   get one order
//   GET /orders/                    search orders (filters below, Page + Limit)

export const orderOperations: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['order'] } },
		options: [
			{
				name: 'Get',
				value: 'get',
				description: 'Get an order by its reference number',
				action: 'Get an order',
			},
			{
				name: 'Get Many',
				value: 'getAll',
				description: 'Search orders by status, date range and other filters',
				action: 'Get many orders',
			},
		],
		default: 'get',
	},
];

export const orderFields: INodeProperties[] = [
	// ---------- order: get ----------
	{
		displayName: 'Order Reference',
		name: 'orderReference',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. 123456789',
		displayOptions: { show: { resource: ['order'], operation: ['get'] } },
		description: 'The 2Checkout order reference number (RefNo) of an approved or paid order',
	},

	// ---------- order: getAll ----------
	{
		displayName: 'Return All',
		name: 'returnAll',
		type: 'boolean',
		default: false,
		displayOptions: { show: { resource: ['order'], operation: ['getAll'] } },
		description: 'Whether to return all results or only up to a given limit',
	},
	{
		displayName: 'Limit',
		name: 'limit',
		type: 'number',
		typeOptions: { minValue: 1 },
		default: 50,
		displayOptions: { show: { resource: ['order'], operation: ['getAll'], returnAll: [false] } },
		description: 'Max number of results to return',
	},
	{
		displayName: 'Filters',
		name: 'filters',
		type: 'collection',
		placeholder: 'Add Filter',
		default: {},
		displayOptions: { show: { resource: ['order'], operation: ['getAll'] } },
		options: [
			{
				displayName: 'Approve Status',
				name: 'ApproveStatus',
				type: 'options',
				options: [
					{ name: 'Fraud', value: 'FRAUD' },
					{ name: 'Invalid Data', value: 'INVALIDDATA' },
					{ name: 'OK', value: 'OK' },
					{ name: 'Waiting', value: 'WAITING' },
				],
				default: 'OK',
				description: 'Only orders with this approval status',
			},
			{
				displayName: 'End Date',
				name: 'EndDate',
				type: 'dateTime',
				default: '',
				description: 'Only orders placed on or before this day',
			},
			{
				displayName: 'External Reference Number',
				name: 'ExternalRefNo',
				type: 'string',
				default: '',
				description: 'Only the order with this external reference number (set by your system)',
			},
			{
				displayName: 'Include Partner Orders',
				name: 'PartnerOrders',
				type: 'boolean',
				default: false,
				description: 'Whether to also include orders placed through partners',
			},
			{
				displayName: 'Include Test Orders',
				name: 'IncludeTestOrders',
				type: 'options',
				options: [
					{ name: 'Yes', value: 'YES' },
					{ name: 'No', value: 'NO' },
					{ name: 'Only Test Orders', value: 'ONLY' },
				],
				default: 'NO',
				description: 'Whether to include test orders in the results',
			},
			{
				displayName: 'Start Date',
				name: 'StartDate',
				type: 'dateTime',
				default: '',
				description:
					'Only orders placed on or after this day. Without a start date, 2Checkout returns only the last 7 days.',
			},
			{
				displayName: 'Status',
				name: 'Status',
				type: 'options',
				options: [
					{ name: 'Canceled', value: 'CANCELED' },
					{ name: 'Complete', value: 'COMPLETE' },
					{ name: 'Pending', value: 'PENDING' },
					{ name: 'Refund', value: 'REFUND' },
				],
				default: 'COMPLETE',
				description: 'Only orders with this status',
			},
		],
	},
];
