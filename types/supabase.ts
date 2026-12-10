// Database types for supabase-js, matching supabase/migrations.
// Can be regenerated with:
//   npx supabase gen types typescript --project-id <project-ref> > types/supabase.ts
// (then re-add the `Row` helper at the bottom).

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      users: {
        Row: {
          id: number;
          first_name: string;
          last_name: string;
          email: string;
          /** null for accounts created with Google sign-in */
          password_hash: string | null;
          google_sub: string | null;
          is_admin: boolean;
          reset_token_hash: string | null;
          reset_token_expires: string | null;
          session_version: number;
          shipping_address: Json | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: number;
          first_name: string;
          last_name: string;
          email: string;
          password_hash?: string | null;
          google_sub?: string | null;
          is_admin?: boolean;
          reset_token_hash?: string | null;
          reset_token_expires?: string | null;
          session_version?: number;
          shipping_address?: Json | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: number;
          first_name?: string;
          last_name?: string;
          email?: string;
          password_hash?: string | null;
          google_sub?: string | null;
          is_admin?: boolean;
          reset_token_hash?: string | null;
          reset_token_expires?: string | null;
          session_version?: number;
          shipping_address?: Json | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      rate_limits: {
        Row: { key: string; count: number; window_start: string };
        Insert: { key: string; count: number; window_start: string };
        Update: { key?: string; count?: number; window_start?: string };
        Relationships: [];
      };
      products: {
        Row: {
          id: number;
          name: string;
          category: string;
          subcategory: string | null;
          price: number;
          stock: number;
          overview: string | null;
          is_active: boolean;
          reorder_level: number;
          styling_tip: string | null;
          image_url: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: number;
          name: string;
          category: string;
          subcategory?: string | null;
          price: number;
          stock?: number;
          overview?: string | null;
          is_active?: boolean;
          reorder_level?: number;
          styling_tip?: string | null;
          image_url?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: number;
          name?: string;
          category?: string;
          subcategory?: string | null;
          price?: number;
          stock?: number;
          overview?: string | null;
          is_active?: boolean;
          reorder_level?: number;
          styling_tip?: string | null;
          image_url?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      product_sizes: {
        Row: {
          id: number;
          product_id: number;
          size: string;
          price: number | null;
          stock: number;
          sort_order: number;
        };
        Insert: {
          id?: number;
          product_id: number;
          size: string;
          price?: number | null;
          stock?: number;
          sort_order?: number;
        };
        Update: {
          id?: number;
          product_id?: number;
          size?: string;
          price?: number | null;
          stock?: number;
          sort_order?: number;
        };
        Relationships: [
          {
            foreignKeyName: "product_sizes_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
        ];
      };
      orders: {
        Row: {
          id: number;
          order_number: string;
          billing_id: string;
          user_id: number | null;
          email: string;
          first_name: string;
          last_name: string;
          address: string;
          city: string;
          province: string;
          zip: string;
          phone: string;
          country: string;
          payment_method: string;
          shipping_cost: number;
          total_amount: number;
          purchase_date: string;
          status: OrderStatus;
          status_updated_at: string | null;
          payment_status: PaymentStatus;
          paid_at: string | null;
          payment_reference: string | null;
        };
        Insert: {
          id?: number;
          order_number: string;
          billing_id: string;
          user_id?: number | null;
          email: string;
          first_name: string;
          last_name: string;
          address: string;
          city: string;
          province: string;
          zip: string;
          phone: string;
          country?: string;
          payment_method: string;
          shipping_cost: number;
          total_amount: number;
          purchase_date?: string;
          status?: OrderStatus;
          status_updated_at?: string | null;
          payment_status?: PaymentStatus;
          paid_at?: string | null;
          payment_reference?: string | null;
        };
        Update: {
          id?: number;
          order_number?: string;
          billing_id?: string;
          user_id?: number | null;
          email?: string;
          first_name?: string;
          last_name?: string;
          address?: string;
          city?: string;
          province?: string;
          zip?: string;
          phone?: string;
          country?: string;
          payment_method?: string;
          shipping_cost?: number;
          total_amount?: number;
          purchase_date?: string;
          status?: OrderStatus;
          status_updated_at?: string | null;
          payment_status?: PaymentStatus;
          paid_at?: string | null;
          payment_reference?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "orders_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      cart_items: {
        Row: {
          id: number;
          user_id: number;
          product_id: number;
          size: string;
          quantity: number;
          created_at: string;
        };
        Insert: {
          id?: number;
          user_id: number;
          product_id: number;
          size?: string;
          quantity: number;
          created_at?: string;
        };
        Update: {
          id?: number;
          user_id?: number;
          product_id?: number;
          size?: string;
          quantity?: number;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "cart_items_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "cart_items_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
        ];
      };
      order_items: {
        Row: {
          id: number;
          order_id: number;
          product_id: number | null;
          name: string;
          image_url: string | null;
          size: string | null;
          quantity: number;
          unit_price: number;
        };
        Insert: {
          id?: number;
          order_id: number;
          product_id?: number | null;
          name: string;
          image_url?: string | null;
          size?: string | null;
          quantity: number;
          unit_price: number;
        };
        Update: {
          id?: number;
          order_id?: number;
          product_id?: number | null;
          name?: string;
          image_url?: string | null;
          size?: string | null;
          quantity?: number;
          unit_price?: number;
        };
        Relationships: [
          {
            foreignKeyName: "order_items_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_items_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
        ];
      };
      suppliers: {
        Row: {
          id: number;
          name: string;
          contact_person: string | null;
          email: string | null;
          phone: string | null;
          address: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: number;
          name: string;
          contact_person?: string | null;
          email?: string | null;
          phone?: string | null;
          address?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: number;
          name?: string;
          contact_person?: string | null;
          email?: string | null;
          phone?: string | null;
          address?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      categories: {
        Row: { slug: string; sort_order: number };
        Insert: { slug: string; sort_order?: number };
        Update: { slug?: string; sort_order?: number };
        Relationships: [];
      };
      subcategories: {
        Row: { category: string; slug: string; sort_order: number };
        Insert: { category: string; slug: string; sort_order?: number };
        Update: { category?: string; slug?: string; sort_order?: number };
        Relationships: [];
      };
      audit_log: {
        Row: {
          id: number;
          table_name: string;
          row_id: number;
          action: "insert" | "update" | "delete";
          changes: Json;
          created_at: string;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
    };
    Views: { [_ in never]: never };
    Functions: {
      place_order: {
        Args: {
          p_user_id: number;
          p_email: string;
          p_order_number: string;
          p_billing_id: string;
          p_shipping: Json;
          p_payment_method: string;
          p_shipping_cost: number;
          p_items: Json;
          p_payment_reference?: string | null;
        };
        Returns: number;
      };
      set_cart: {
        Args: { p_user_id: number; p_items: Json };
        Returns: undefined;
      };
      set_cart_line: {
        Args: { p_user_id: number; p_product_id: number; p_size: string | null; p_quantity: number; p_mode: "add" | "set" };
        Returns: number;
      };
      admin_set_order_status: {
        Args: { p_order_id: number; p_status: "shipped" | "delivered" };
        Returns: undefined;
      };
      admin_cancel_order: {
        Args: { p_order_id: number };
        Returns: undefined;
      };
      admin_set_payment_status: {
        Args: { p_order_id: number; p_payment_status: "paid" | "unpaid" | "refunded" };
        Returns: undefined;
      };
      admin_restock: {
        Args: { p_product_id: number; p_supplier_id: number | null; p_quantity: number; p_size: string | null };
        Returns: undefined;
      };
      set_product_sizes: {
        Args: { p_product_id: number; p_sizes: Json; p_stock: number };
        Returns: undefined;
      };
      hit_rate_limit: {
        Args: { p_key: string; p_limit: number; p_window_seconds: number };
        Returns: number;
      };
      admin_stats: {
        Args: Record<PropertyKey, never>;
        Returns: { total_products: number; total_orders: number; total_earnings: number }[];
      };
      admin_low_stock: {
        Args: Record<PropertyKey, never>;
        Returns: { product_id: number; name: string; size: string | null; stock: number; reorder_level: number }[];
      };
      cleanup_expired: {
        Args: Record<PropertyKey, never>;
        Returns: undefined;
      };
    };
    Enums: { [_ in never]: never };
    CompositeTypes: { [_ in never]: never };
  };
};

export type OrderStatus = "pending" | "shipped" | "delivered" | "cancelled";
export type PaymentStatus = "unpaid" | "paid" | "refund_due" | "refunded";

export type Row<T extends keyof Database["public"]["Tables"]> = Database["public"]["Tables"][T]["Row"];
