export interface ReceiptLineItem {
  name: string;
  quantity: number;
  unitPrice: number;
  discount: number;
  total: number;
}

export interface ReceiptJson {
  merchant: string | null;
  date: string | null;
  lineItems: ReceiptLineItem[];
  subtotal: number | null;
  tax: number | null;
  shipping: number | null;
  total: number | null;
}
