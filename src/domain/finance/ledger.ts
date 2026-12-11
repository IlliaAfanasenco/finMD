import { documentTypes, transactionTypes, type Currency as CompanyCurrency } from './model';

export const operationTypes = transactionTypes;
export type OperationType = (typeof operationTypes)[number];

export const expenseCategories = [
  'rent',
  'payroll',
  'equipment',
  'materials',
  'marketing',
  'transport',
  'internet',
  'software',
  'other',
] as const;
export type ExpenseCategory = (typeof expenseCategories)[number];
export type Category = string;
export type AccountKey = string;
export type OperationStatus = 'posted' | 'pending' | 'draft' | 'cancelled';
export type DocumentStatus = 'new' | 'review' | 'processed' | 'invalid';
export type DocumentType = (typeof documentTypes)[number];
export type DemoDescription =
  | 'webDevelopment'
  | 'softwareDevelopment'
  | 'beautyServices'
  | 'productSales'
  | 'equipmentPurchase'
  | 'hosting'
  | 'licenses'
  | 'mobileInternet'
  | 'studioRent'
  | 'studioMaterials'
  | 'staffPayments'
  | 'marketingCampaign'
  | 'inventory'
  | 'warehouseRent'
  | 'delivery'
  | 'supplies'
  | 'accountTransfer';

export type Account = {
  companyId: string;
  currency: CompanyCurrency;
  key: AccountKey;
  openingDate: string;
  opening: bigint;
};

export type Operation = {
  id: string;
  companyId: string;
  currency: CompanyCurrency;
  date: string;
  title: string;
  type: OperationType;
  category: Category;
  amount: bigint;
  account: AccountKey;
  destination?: AccountKey;
  status: OperationStatus;
  counterparty?: string;
  description?: DemoDescription;
  direction?: 'income' | 'expense';
  transferLeg?: 'income' | 'expense';
  destinationAmount?: bigint;
  destinationCurrency?: CompanyCurrency;
  accountName?: string;
  destinationName?: string;
  categoryName?: string;
};
