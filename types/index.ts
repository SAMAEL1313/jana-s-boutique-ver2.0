import type { OrderStatus, PaymentStatus } from "@/types/supabase";

export type { OrderStatus, PaymentStatus };

export type Category =
  | "tops"
  | "bottoms"
  | "vestments"
  | "dresses"
  | "perfumes"
  | "shoes"
  | "accessories";

export interface Product {
  id: number;
  name: string;
  category: Category;
  subcategory: string | null;
  /** Display label, e.g. "Shoes > Heels" */
  folder: string;
  price: number;
  /** For a product with sizes, the total of all sizes. */
  stock: number;
  overview: string | null;
  /** In display order; empty for products without sizes (earrings, handbags). */
  sizes: ProductSize[];
  stylingTip: string | null;
  imageUrl: string | null;
  /** false: hidden from the store by the admin (kept for order and stock history). */
  isActive: boolean;
  /** The dashboard lists the product (or a size) when its stock is below this. */
  reorderLevel: number;
}

// A type, not an interface, so it can be sent to Postgres as Json.
export type ProductSize = {
  size: string;
  /** null: the product's own price */
  price: number | null;
  stock: number;
};

/** A product in one size. `price` and `stock` are that size's (see sizeDetails). */
export interface CartItem extends Product {
  quantity: number;
  size: string | null;
}

export interface SessionUser {
  id: number;
  email: string;
  firstName: string;
  lastName: string;
  isAdmin: boolean;
}

export interface ShippingAddress {
  firstName: string;
  lastName: string;
  address: string;
  city: string;
  province: string;
  zip: string;
  phone: string;
  country: string;
}

export interface OrderItemDTO {
  id: number;
  productId: number | null;
  name: string;
  imageUrl: string | null;
  size: string | null;
  quantity: number;
  unitPrice: number;
}

export interface OrderDTO {
  id: number;
  orderNumber: string;
  email: string;
  firstName: string;
  lastName: string;
  address: string;
  city: string;
  province: string;
  zip: string;
  phone: string;
  paymentMethod: string;
  shippingCost: number;
  totalAmount: number;
  createdAt: string;
  status: OrderStatus;
  statusUpdatedAt: string | null;
  paymentStatus: PaymentStatus;
  paidAt: string | null;
  /** The GCash reference number the customer entered; null for orders placed before it was asked. */
  paymentReference: string | null;
  items: OrderItemDTO[];
}

export interface SupplierDTO {
  id: number;
  name: string;
}

export interface CustomerDTO {
  id: number;
  firstName: string;
  lastName: string;
  email: string;
}

export type ApiResult<T = object> =
  | ({ success: true } & T)
  | { success: false; message: string };
