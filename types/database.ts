export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      agencies: {
        Row: {
          account_code: string | null
          account_holder: string | null
          address: string
          agency_code: string
          bank_name: string | null
          citizen_id: string | null
          contract_end: string | null
          contract_start: string | null
          created_at: string
          district: string | null
          email: string | null
          first_name: string
          id: string
          is_active: boolean
          last_name: string
          line_id: string | null
          name_en: string | null
          phone: string | null
          postal_code: string | null
          province: string | null
          road: string | null
          sub_district: string | null
          tax_id: string
          wht: boolean | null
        }
        Insert: {
          account_code?: string | null
          account_holder?: string | null
          address?: string
          agency_code: string
          bank_name?: string | null
          citizen_id?: string | null
          contract_end?: string | null
          contract_start?: string | null
          created_at?: string
          district?: string | null
          email?: string | null
          first_name: string
          id?: string
          is_active?: boolean
          last_name: string
          line_id?: string | null
          name_en?: string | null
          phone?: string | null
          postal_code?: string | null
          province?: string | null
          road?: string | null
          sub_district?: string | null
          tax_id?: string
          wht?: boolean | null
        }
        Update: {
          account_code?: string | null
          account_holder?: string | null
          address?: string
          agency_code?: string
          bank_name?: string | null
          citizen_id?: string | null
          contract_end?: string | null
          contract_start?: string | null
          created_at?: string
          district?: string | null
          email?: string | null
          first_name?: string
          id?: string
          is_active?: boolean
          last_name?: string
          line_id?: string | null
          name_en?: string | null
          phone?: string | null
          postal_code?: string | null
          province?: string | null
          road?: string | null
          sub_district?: string | null
          tax_id?: string
          wht?: boolean | null
        }
        Relationships: []
      }
      branches: {
        Row: {
          address: string | null
          branch_no: number | null
          code: string
          created_at: string | null
          created_by_username: string | null
          district: string | null
          id: string
          is_active: boolean | null
          name: string
          postal_code: string | null
          province: string | null
          road: string | null
          sub_district: string | null
          tax_id: string | null
          updated_at: string | null
          updated_by_username: string | null
        }
        Insert: {
          address?: string | null
          branch_no?: number | null
          code: string
          created_at?: string | null
          created_by_username?: string | null
          district?: string | null
          id?: string
          is_active?: boolean | null
          name: string
          postal_code?: string | null
          province?: string | null
          road?: string | null
          sub_district?: string | null
          tax_id?: string | null
          updated_at?: string | null
          updated_by_username?: string | null
        }
        Update: {
          address?: string | null
          branch_no?: number | null
          code?: string
          created_at?: string | null
          created_by_username?: string | null
          district?: string | null
          id?: string
          is_active?: boolean | null
          name?: string
          postal_code?: string | null
          province?: string | null
          road?: string | null
          sub_district?: string | null
          tax_id?: string | null
          updated_at?: string | null
          updated_by_username?: string | null
        }
        Relationships: []
      }
      bundle_categories: {
        Row: {
          code: string
          created_at: string | null
          id: string
          is_active: boolean
          name: string
        }
        Insert: {
          code: string
          created_at?: string | null
          id?: string
          is_active?: boolean
          name: string
        }
        Update: {
          code?: string
          created_at?: string | null
          id?: string
          is_active?: boolean
          name?: string
        }
        Relationships: []
      }
      bundle_groups: {
        Row: {
          category_id: string | null
          code: string
          created_at: string | null
          id: string
          is_active: boolean
          name: string
        }
        Insert: {
          category_id?: string | null
          code: string
          created_at?: string | null
          id?: string
          is_active?: boolean
          name: string
        }
        Update: {
          category_id?: string | null
          code?: string
          created_at?: string | null
          id?: string
          is_active?: boolean
          name?: string
        }
        Relationships: [
          {
            foreignKeyName: "bundle_groups_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "bundle_categories"
            referencedColumns: ["id"]
          },
        ]
      }
      bundle_items: {
        Row: {
          bundle_id: string
          face_value: number
          id: string
          qty: number
          sku_id: string
        }
        Insert: {
          bundle_id: string
          face_value?: number
          id?: string
          qty?: number
          sku_id: string
        }
        Update: {
          bundle_id?: string
          face_value?: number
          id?: string
          qty?: number
          sku_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "bundle_items_bundle_id_fkey"
            columns: ["bundle_id"]
            isOneToOne: false
            referencedRelation: "bundles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bundle_items_sku_id_fkey"
            columns: ["sku_id"]
            isOneToOne: false
            referencedRelation: "skus"
            referencedColumns: ["id"]
          },
        ]
      }
      bundle_types: {
        Row: {
          code: string
          created_at: string | null
          group_id: string | null
          id: string
          is_active: boolean
          name: string
        }
        Insert: {
          code: string
          created_at?: string | null
          group_id?: string | null
          id?: string
          is_active?: boolean
          name: string
        }
        Update: {
          code?: string
          created_at?: string | null
          group_id?: string | null
          id?: string
          is_active?: boolean
          name?: string
        }
        Relationships: [
          {
            foreignKeyName: "bundle_types_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "bundle_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      bundles: {
        Row: {
          category_id: string | null
          code: string
          created_at: string | null
          group_id: string | null
          id: string
          is_active: boolean | null
          name: string
          price: number
          price_max: number | null
          price_min: number | null
          price_type: string
          remark: string | null
          type_id: string | null
          valid_from: string | null
          valid_until: string | null
        }
        Insert: {
          category_id?: string | null
          code: string
          created_at?: string | null
          group_id?: string | null
          id?: string
          is_active?: boolean | null
          name: string
          price?: number
          price_max?: number | null
          price_min?: number | null
          price_type?: string
          remark?: string | null
          type_id?: string | null
          valid_from?: string | null
          valid_until?: string | null
        }
        Update: {
          category_id?: string | null
          code?: string
          created_at?: string | null
          group_id?: string | null
          id?: string
          is_active?: boolean | null
          name?: string
          price?: number
          price_max?: number | null
          price_min?: number | null
          price_type?: string
          remark?: string | null
          type_id?: string | null
          valid_from?: string | null
          valid_until?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "bundles_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "bundle_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bundles_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "bundle_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bundles_type_id_fkey"
            columns: ["type_id"]
            isOneToOne: false
            referencedRelation: "bundle_types"
            referencedColumns: ["id"]
          },
        ]
      }
      clinic_staff: {
        Row: {
          code: string | null
          created_at: string | null
          doctor_group_id: string | null
          id: string
          is_active: boolean
          name: string
          role: string
          sort_order: number
        }
        Insert: {
          code?: string | null
          created_at?: string | null
          doctor_group_id?: string | null
          id?: string
          is_active?: boolean
          name: string
          role: string
          sort_order?: number
        }
        Update: {
          code?: string | null
          created_at?: string | null
          doctor_group_id?: string | null
          id?: string
          is_active?: boolean
          name?: string
          role?: string
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "clinic_staff_doctor_group_id_fkey"
            columns: ["doctor_group_id"]
            isOneToOne: false
            referencedRelation: "doctor_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      commission_rates: {
        Row: {
          amount: number
          created_at: string | null
          id: string
          is_active: boolean | null
          rate_name: string | null
          sku_id: string
          staff_id: string | null
          type: string
        }
        Insert: {
          amount?: number
          created_at?: string | null
          id?: string
          is_active?: boolean | null
          rate_name?: string | null
          sku_id: string
          staff_id?: string | null
          type: string
        }
        Update: {
          amount?: number
          created_at?: string | null
          id?: string
          is_active?: boolean | null
          rate_name?: string | null
          sku_id?: string
          staff_id?: string | null
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "commission_rates_staff_id_fkey"
            columns: ["staff_id"]
            isOneToOne: false
            referencedRelation: "clinic_staff"
            referencedColumns: ["id"]
          },
        ]
      }
      commission_settings: {
        Row: {
          id: string
          sku_id: string
          therapist_split_mode: string
          updated_at: string | null
        }
        Insert: {
          id?: string
          sku_id: string
          therapist_split_mode?: string
          updated_at?: string | null
        }
        Update: {
          id?: string
          sku_id?: string
          therapist_split_mode?: string
          updated_at?: string | null
        }
        Relationships: []
      }
      complimentary_types: {
        Row: {
          created_at: string | null
          id: string
          is_active: boolean
          name: string
          sort_order: number
        }
        Insert: {
          created_at?: string | null
          id?: string
          is_active?: boolean
          name: string
          sort_order?: number
        }
        Update: {
          created_at?: string | null
          id?: string
          is_active?: boolean
          name?: string
          sort_order?: number
        }
        Relationships: []
      }
      contract_branches: {
        Row: {
          branch_id: string
          contract_id: string
          id: string
          split_pct: number
        }
        Insert: {
          branch_id: string
          contract_id: string
          id?: string
          split_pct?: number
        }
        Update: {
          branch_id?: string
          contract_id?: string
          id?: string
          split_pct?: number
        }
        Relationships: [
          {
            foreignKeyName: "contract_branches_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contract_branches_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "contracts"
            referencedColumns: ["id"]
          },
        ]
      }
      contract_item_details: {
        Row: {
          contract_item_id: string
          id: string
          qty: number
          sku_id: string
          total_value: number
          unit_value: number
        }
        Insert: {
          contract_item_id: string
          id?: string
          qty?: number
          sku_id: string
          total_value: number
          unit_value: number
        }
        Update: {
          contract_item_id?: string
          id?: string
          qty?: number
          sku_id?: string
          total_value?: number
          unit_value?: number
        }
        Relationships: [
          {
            foreignKeyName: "contract_item_details_contract_item_id_fkey"
            columns: ["contract_item_id"]
            isOneToOne: false
            referencedRelation: "contract_items"
            referencedColumns: ["id"]
          },
        ]
      }
      contract_items: {
        Row: {
          bundle_id: string | null
          contract_id: string
          doctor_id: string | null
          id: string
          item_type: string
          qty: number
          sku_id: string | null
          total_price: number
          unit_price: number
        }
        Insert: {
          bundle_id?: string | null
          contract_id: string
          doctor_id?: string | null
          id?: string
          item_type: string
          qty?: number
          sku_id?: string | null
          total_price: number
          unit_price: number
        }
        Update: {
          bundle_id?: string | null
          contract_id?: string
          doctor_id?: string | null
          id?: string
          item_type?: string
          qty?: number
          sku_id?: string | null
          total_price?: number
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "contract_items_bundle_id_fkey"
            columns: ["bundle_id"]
            isOneToOne: false
            referencedRelation: "bundles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contract_items_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contract_items_doctor_id_fkey"
            columns: ["doctor_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      contract_sellers: {
        Row: {
          contract_id: string
          id: string
          seller_id: string | null
          split_pct: number
        }
        Insert: {
          contract_id: string
          id?: string
          seller_id?: string | null
          split_pct?: number
        }
        Update: {
          contract_id?: string
          id?: string
          seller_id?: string | null
          split_pct?: number
        }
        Relationships: [
          {
            foreignKeyName: "contract_sellers_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contract_sellers_seller_id_fkey"
            columns: ["seller_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      contracts: {
        Row: {
          branch_id: string | null
          contract_no: string
          created_at: string | null
          created_by: string | null
          id: string
          member_id: string
          status: string
        }
        Insert: {
          branch_id?: string | null
          contract_no: string
          created_at?: string | null
          created_by?: string | null
          id?: string
          member_id: string
          status?: string
        }
        Update: {
          branch_id?: string | null
          contract_no?: string
          created_at?: string | null
          created_by?: string | null
          id?: string
          member_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "contracts_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contracts_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contracts_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contracts_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members_with_age"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_edit_logs: {
        Row: {
          changes: Json
          edited_at: string
          edited_by_user_id: string | null
          edited_by_username: string
          id: string
          member_code: string
          member_id: string
        }
        Insert: {
          changes?: Json
          edited_at?: string
          edited_by_user_id?: string | null
          edited_by_username: string
          id?: string
          member_code: string
          member_id: string
        }
        Update: {
          changes?: Json
          edited_at?: string
          edited_by_user_id?: string | null
          edited_by_username?: string
          id?: string
          member_code?: string
          member_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "customer_edit_logs_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_edit_logs_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members_with_age"
            referencedColumns: ["id"]
          },
        ]
      }
      dashboards: {
        Row: {
          created_at: string | null
          dashboard_key: string
          description: string | null
          id: string
          is_active: boolean | null
          name: string
        }
        Insert: {
          created_at?: string | null
          dashboard_key: string
          description?: string | null
          id?: string
          is_active?: boolean | null
          name: string
        }
        Update: {
          created_at?: string | null
          dashboard_key?: string
          description?: string | null
          id?: string
          is_active?: boolean | null
          name?: string
        }
        Relationships: []
      }
      deposit_transactions: {
        Row: {
          amount: number
          contract_id: string | null
          created_at: string | null
          id: string
          member_id: string | null
          receipt_id: string | null
          remaining_amount: number | null
          transaction_id: string | null
          type: string
          wallet_id: string
        }
        Insert: {
          amount: number
          contract_id?: string | null
          created_at?: string | null
          id?: string
          member_id?: string | null
          receipt_id?: string | null
          remaining_amount?: number | null
          transaction_id?: string | null
          type: string
          wallet_id: string
        }
        Update: {
          amount?: number
          contract_id?: string | null
          created_at?: string | null
          id?: string
          member_id?: string | null
          receipt_id?: string | null
          remaining_amount?: number | null
          transaction_id?: string | null
          type?: string
          wallet_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "deposit_transactions_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deposit_transactions_receipt_id_fkey"
            columns: ["receipt_id"]
            isOneToOne: false
            referencedRelation: "receipts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deposit_transactions_transaction_id_fkey"
            columns: ["transaction_id"]
            isOneToOne: false
            referencedRelation: "transactions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deposit_transactions_wallet_id_fkey"
            columns: ["wallet_id"]
            isOneToOne: false
            referencedRelation: "deposit_wallets"
            referencedColumns: ["id"]
          },
        ]
      }
      deposit_wallets: {
        Row: {
          balance: number | null
          created_at: string | null
          id: string
          member_id: string
          updated_at: string | null
        }
        Insert: {
          balance?: number | null
          created_at?: string | null
          id?: string
          member_id: string
          updated_at?: string | null
        }
        Update: {
          balance?: number | null
          created_at?: string | null
          id?: string
          member_id?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "deposit_wallets_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: true
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deposit_wallets_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: true
            referencedRelation: "members_with_age"
            referencedColumns: ["id"]
          },
        ]
      }
      discount_approvals: {
        Row: {
          approved_by: string | null
          contract_id: string
          created_at: string | null
          discount_pct: number
          discounted_amount: number
          id: string
          invoice_id: string | null
          original_amount: number
          requested_by: string
          status: string
          updated_at: string | null
        }
        Insert: {
          approved_by?: string | null
          contract_id: string
          created_at?: string | null
          discount_pct: number
          discounted_amount: number
          id?: string
          invoice_id?: string | null
          original_amount: number
          requested_by: string
          status?: string
          updated_at?: string | null
        }
        Update: {
          approved_by?: string | null
          contract_id?: string
          created_at?: string | null
          discount_pct?: number
          discounted_amount?: number
          id?: string
          invoice_id?: string | null
          original_amount?: number
          requested_by?: string
          status?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "discount_approvals_approved_by_fkey"
            columns: ["approved_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "discount_approvals_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "discount_approvals_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "discount_approvals_requested_by_fkey"
            columns: ["requested_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      doctor_group_category_rates: {
        Row: {
          category_id: string
          consult_unit: string
          consult_value: number
          created_at: string | null
          df_unit: string
          df_value: number
          doctor_group_id: string
          id: string
        }
        Insert: {
          category_id: string
          consult_unit?: string
          consult_value?: number
          created_at?: string | null
          df_unit?: string
          df_value?: number
          doctor_group_id: string
          id?: string
        }
        Update: {
          category_id?: string
          consult_unit?: string
          consult_value?: number
          created_at?: string | null
          df_unit?: string
          df_value?: number
          doctor_group_id?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "doctor_group_category_rates_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "sku_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "doctor_group_category_rates_doctor_group_id_fkey"
            columns: ["doctor_group_id"]
            isOneToOne: false
            referencedRelation: "doctor_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      doctor_groups: {
        Row: {
          consult_pct: number
          consult_unit: string
          created_at: string | null
          df_pct: number
          df_unit: string
          id: string
          is_active: boolean
          mode: string
          name: string
        }
        Insert: {
          consult_pct?: number
          consult_unit?: string
          created_at?: string | null
          df_pct?: number
          df_unit?: string
          id?: string
          is_active?: boolean
          mode?: string
          name: string
        }
        Update: {
          consult_pct?: number
          consult_unit?: string
          created_at?: string | null
          df_pct?: number
          df_unit?: string
          id?: string
          is_active?: boolean
          mode?: string
          name?: string
        }
        Relationships: []
      }
      dropdown_configs: {
        Row: {
          category: string
          id: string
          is_active: boolean | null
          label: string
          sort_order: number | null
          value: string
        }
        Insert: {
          category: string
          id?: string
          is_active?: boolean | null
          label: string
          sort_order?: number | null
          value: string
        }
        Update: {
          category?: string
          id?: string
          is_active?: boolean | null
          label?: string
          sort_order?: number | null
          value?: string
        }
        Relationships: []
      }
      invoices: {
        Row: {
          contract_id: string
          created_at: string | null
          discount_amount: number | null
          id: string
          invoice_no: string
          net_amount: number
          status: string
          total_amount: number
        }
        Insert: {
          contract_id: string
          created_at?: string | null
          discount_amount?: number | null
          id?: string
          invoice_no: string
          net_amount: number
          status?: string
          total_amount: number
        }
        Update: {
          contract_id?: string
          created_at?: string | null
          discount_amount?: number | null
          id?: string
          invoice_no?: string
          net_amount?: number
          status?: string
          total_amount?: number
        }
        Relationships: [
          {
            foreignKeyName: "invoices_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "contracts"
            referencedColumns: ["id"]
          },
        ]
      }
      job_order_commissions: {
        Row: {
          amount: number
          commission_rate_id: string | null
          commission_type: string
          created_at: string | null
          id: string
          job_order_id: string
          staff_id: string | null
          user_id: string | null
        }
        Insert: {
          amount?: number
          commission_rate_id?: string | null
          commission_type: string
          created_at?: string | null
          id?: string
          job_order_id: string
          staff_id?: string | null
          user_id?: string | null
        }
        Update: {
          amount?: number
          commission_rate_id?: string | null
          commission_type?: string
          created_at?: string | null
          id?: string
          job_order_id?: string
          staff_id?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "job_order_commissions_commission_rate_id_fkey"
            columns: ["commission_rate_id"]
            isOneToOne: false
            referencedRelation: "commission_rates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "job_order_commissions_job_order_id_fkey"
            columns: ["job_order_id"]
            isOneToOne: false
            referencedRelation: "job_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "job_order_commissions_staff_id_fkey"
            columns: ["staff_id"]
            isOneToOne: false
            referencedRelation: "clinic_staff"
            referencedColumns: ["id"]
          },
        ]
      }
      job_order_doctors: {
        Row: {
          id: string
          job_order_id: string
          staff_id: string
        }
        Insert: {
          id?: string
          job_order_id: string
          staff_id: string
        }
        Update: {
          id?: string
          job_order_id?: string
          staff_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "job_order_doctors_job_order_id_fkey"
            columns: ["job_order_id"]
            isOneToOne: false
            referencedRelation: "job_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "job_order_doctors_staff_id_fkey"
            columns: ["staff_id"]
            isOneToOne: false
            referencedRelation: "clinic_staff"
            referencedColumns: ["id"]
          },
        ]
      }
      job_order_item_tasks: {
        Row: {
          commission_mode: string | null
          created_at: string | null
          id: string
          job_order_id: string
          job_order_item_id: string
          position: number | null
          staff_id: string
          staff_role: string
          task_amount: number
          task_id: string | null
          task_unit: string
        }
        Insert: {
          commission_mode?: string | null
          created_at?: string | null
          id?: string
          job_order_id: string
          job_order_item_id: string
          position?: number | null
          staff_id: string
          staff_role: string
          task_amount?: number
          task_id?: string | null
          task_unit?: string
        }
        Update: {
          commission_mode?: string | null
          created_at?: string | null
          id?: string
          job_order_id?: string
          job_order_item_id?: string
          position?: number | null
          staff_id?: string
          staff_role?: string
          task_amount?: number
          task_id?: string | null
          task_unit?: string
        }
        Relationships: [
          {
            foreignKeyName: "job_order_item_tasks_job_order_id_fkey"
            columns: ["job_order_id"]
            isOneToOne: false
            referencedRelation: "job_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "job_order_item_tasks_job_order_item_id_fkey"
            columns: ["job_order_item_id"]
            isOneToOne: false
            referencedRelation: "job_order_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "job_order_item_tasks_staff_id_fkey"
            columns: ["staff_id"]
            isOneToOne: false
            referencedRelation: "clinic_staff"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "job_order_item_tasks_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "service_tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      job_order_items: {
        Row: {
          bundle_code: string | null
          bundle_id: string | null
          category_name: string | null
          group_name: string | null
          id: string
          job_order_id: string
          qty_used: number
          service_balance_id: string
          service_id: string | null
          sku_id: string | null
          sku_name: string | null
          type_name: string | null
          unit_value: number | null
        }
        Insert: {
          bundle_code?: string | null
          bundle_id?: string | null
          category_name?: string | null
          group_name?: string | null
          id?: string
          job_order_id: string
          qty_used?: number
          service_balance_id: string
          service_id?: string | null
          sku_id?: string | null
          sku_name?: string | null
          type_name?: string | null
          unit_value?: number | null
        }
        Update: {
          bundle_code?: string | null
          bundle_id?: string | null
          category_name?: string | null
          group_name?: string | null
          id?: string
          job_order_id?: string
          qty_used?: number
          service_balance_id?: string
          service_id?: string | null
          sku_id?: string | null
          sku_name?: string | null
          type_name?: string | null
          unit_value?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "job_order_items_job_order_id_fkey"
            columns: ["job_order_id"]
            isOneToOne: false
            referencedRelation: "job_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "job_order_items_service_balance_id_fkey"
            columns: ["service_balance_id"]
            isOneToOne: false
            referencedRelation: "service_balance"
            referencedColumns: ["id"]
          },
        ]
      }
      job_order_therapists: {
        Row: {
          id: string
          job_order_id: string
          therapist_id: string
        }
        Insert: {
          id?: string
          job_order_id: string
          therapist_id: string
        }
        Update: {
          id?: string
          job_order_id?: string
          therapist_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "job_order_therapists_job_order_id_fkey"
            columns: ["job_order_id"]
            isOneToOne: false
            referencedRelation: "job_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      job_orders: {
        Row: {
          branch_id: string | null
          confirmed_at: string | null
          contract_id: string | null
          created_at: string | null
          doctor_id: string | null
          id: string
          job_order_no: string
          member_id: string
          notes: string | null
          status: string
          transaction_id: string | null
        }
        Insert: {
          branch_id?: string | null
          confirmed_at?: string | null
          contract_id?: string | null
          created_at?: string | null
          doctor_id?: string | null
          id?: string
          job_order_no: string
          member_id: string
          notes?: string | null
          status?: string
          transaction_id?: string | null
        }
        Update: {
          branch_id?: string | null
          confirmed_at?: string | null
          contract_id?: string | null
          created_at?: string | null
          doctor_id?: string | null
          id?: string
          job_order_no?: string
          member_id?: string
          notes?: string | null
          status?: string
          transaction_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "job_orders_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "job_orders_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "job_orders_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "job_orders_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members_with_age"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "job_orders_transaction_id_fkey"
            columns: ["transaction_id"]
            isOneToOne: false
            referencedRelation: "transactions"
            referencedColumns: ["id"]
          },
        ]
      }
      member_storage_albums: {
        Row: {
          category: string
          created_at: string | null
          created_by_username: string | null
          id: string
          member_id: string
          name: string
        }
        Insert: {
          category: string
          created_at?: string | null
          created_by_username?: string | null
          id?: string
          member_id: string
          name: string
        }
        Update: {
          category?: string
          created_at?: string | null
          created_by_username?: string | null
          id?: string
          member_id?: string
          name?: string
        }
        Relationships: [
          {
            foreignKeyName: "member_storage_albums_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "member_storage_albums_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members_with_age"
            referencedColumns: ["id"]
          },
        ]
      }
      member_storage_files: {
        Row: {
          album_id: string
          created_at: string | null
          file_name: string
          file_path: string
          id: string
          member_id: string
          mime_type: string | null
          size_bytes: number | null
          uploaded_by_username: string | null
        }
        Insert: {
          album_id: string
          created_at?: string | null
          file_name: string
          file_path: string
          id?: string
          member_id: string
          mime_type?: string | null
          size_bytes?: number | null
          uploaded_by_username?: string | null
        }
        Update: {
          album_id?: string
          created_at?: string | null
          file_name?: string
          file_path?: string
          id?: string
          member_id?: string
          mime_type?: string | null
          size_bytes?: number | null
          uploaded_by_username?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "member_storage_files_album_id_fkey"
            columns: ["album_id"]
            isOneToOne: false
            referencedRelation: "member_storage_albums"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "member_storage_files_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "member_storage_files_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members_with_age"
            referencedColumns: ["id"]
          },
        ]
      }
      members: {
        Row: {
          address_amphoe: string | null
          address_lane: string | null
          address_moo: string | null
          address_no: string | null
          address_province: string | null
          address_road: string | null
          address_tambon: string | null
          address_zip: string | null
          allergies: string | null
          appointment_channel: string | null
          branch_id: string | null
          created_at: string | null
          created_by: string | null
          created_by_username: string | null
          date_of_birth: string | null
          email: string | null
          facebook: string | null
          first_name: string
          gender: string | null
          id: string
          id_number: string
          last_name: string
          line_id: string | null
          medical_conditions: string | null
          member_code: string
          middle_name: string | null
          nationality: string
          nationality_type: string
          nickname: string | null
          phone: string | null
          phone_alt: string | null
          source_channel: string | null
          special_remarks: string | null
          updated_at: string | null
        }
        Insert: {
          address_amphoe?: string | null
          address_lane?: string | null
          address_moo?: string | null
          address_no?: string | null
          address_province?: string | null
          address_road?: string | null
          address_tambon?: string | null
          address_zip?: string | null
          allergies?: string | null
          appointment_channel?: string | null
          branch_id?: string | null
          created_at?: string | null
          created_by?: string | null
          created_by_username?: string | null
          date_of_birth?: string | null
          email?: string | null
          facebook?: string | null
          first_name: string
          gender?: string | null
          id?: string
          id_number: string
          last_name: string
          line_id?: string | null
          medical_conditions?: string | null
          member_code: string
          middle_name?: string | null
          nationality: string
          nationality_type: string
          nickname?: string | null
          phone?: string | null
          phone_alt?: string | null
          source_channel?: string | null
          special_remarks?: string | null
          updated_at?: string | null
        }
        Update: {
          address_amphoe?: string | null
          address_lane?: string | null
          address_moo?: string | null
          address_no?: string | null
          address_province?: string | null
          address_road?: string | null
          address_tambon?: string | null
          address_zip?: string | null
          allergies?: string | null
          appointment_channel?: string | null
          branch_id?: string | null
          created_at?: string | null
          created_by?: string | null
          created_by_username?: string | null
          date_of_birth?: string | null
          email?: string | null
          facebook?: string | null
          first_name?: string
          gender?: string | null
          id?: string
          id_number?: string
          last_name?: string
          line_id?: string | null
          medical_conditions?: string | null
          member_code?: string
          middle_name?: string | null
          nationality?: string
          nationality_type?: string
          nickname?: string | null
          phone?: string | null
          phone_alt?: string | null
          source_channel?: string | null
          special_remarks?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "members_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "members_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      opd_records: {
        Row: {
          album_name: string | null
          created_at: string | null
          created_by: string | null
          file_name: string | null
          file_url: string
          id: string
          member_id: string
          opd_visit_id: string | null
        }
        Insert: {
          album_name?: string | null
          created_at?: string | null
          created_by?: string | null
          file_name?: string | null
          file_url: string
          id?: string
          member_id: string
          opd_visit_id?: string | null
        }
        Update: {
          album_name?: string | null
          created_at?: string | null
          created_by?: string | null
          file_name?: string | null
          file_url?: string
          id?: string
          member_id?: string
          opd_visit_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "opd_records_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opd_records_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opd_records_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members_with_age"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opd_records_opd_visit_id_fkey"
            columns: ["opd_visit_id"]
            isOneToOne: false
            referencedRelation: "opd_visits"
            referencedColumns: ["id"]
          },
        ]
      }
      opd_visit_invoices: {
        Row: {
          created_at: string | null
          id: string
          invoice_id: string
          opd_visit_id: string
        }
        Insert: {
          created_at?: string | null
          id?: string
          invoice_id: string
          opd_visit_id: string
        }
        Update: {
          created_at?: string | null
          id?: string
          invoice_id?: string
          opd_visit_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "opd_visit_invoices_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opd_visit_invoices_opd_visit_id_fkey"
            columns: ["opd_visit_id"]
            isOneToOne: false
            referencedRelation: "opd_visits"
            referencedColumns: ["id"]
          },
        ]
      }
      opd_visit_job_orders: {
        Row: {
          created_at: string | null
          id: string
          job_order_id: string
          opd_visit_id: string
        }
        Insert: {
          created_at?: string | null
          id?: string
          job_order_id: string
          opd_visit_id: string
        }
        Update: {
          created_at?: string | null
          id?: string
          job_order_id?: string
          opd_visit_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "opd_visit_job_orders_job_order_id_fkey"
            columns: ["job_order_id"]
            isOneToOne: false
            referencedRelation: "job_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opd_visit_job_orders_opd_visit_id_fkey"
            columns: ["opd_visit_id"]
            isOneToOne: false
            referencedRelation: "opd_visits"
            referencedColumns: ["id"]
          },
        ]
      }
      opd_visit_notes: {
        Row: {
          created_at: string | null
          created_by: string | null
          created_by_username: string | null
          id: string
          member_id: string
          note_text: string
          opd_visit_id: string
        }
        Insert: {
          created_at?: string | null
          created_by?: string | null
          created_by_username?: string | null
          id?: string
          member_id: string
          note_text: string
          opd_visit_id: string
        }
        Update: {
          created_at?: string | null
          created_by?: string | null
          created_by_username?: string | null
          id?: string
          member_id?: string
          note_text?: string
          opd_visit_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "opd_visit_notes_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opd_visit_notes_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opd_visit_notes_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members_with_age"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opd_visit_notes_opd_visit_id_fkey"
            columns: ["opd_visit_id"]
            isOneToOne: false
            referencedRelation: "opd_visits"
            referencedColumns: ["id"]
          },
        ]
      }
      opd_visit_purposes: {
        Row: {
          created_at: string | null
          id: string
          opd_visit_id: string
          purpose: string
        }
        Insert: {
          created_at?: string | null
          id?: string
          opd_visit_id: string
          purpose: string
        }
        Update: {
          created_at?: string | null
          id?: string
          opd_visit_id?: string
          purpose?: string
        }
        Relationships: [
          {
            foreignKeyName: "opd_visit_purposes_opd_visit_id_fkey"
            columns: ["opd_visit_id"]
            isOneToOne: false
            referencedRelation: "opd_visits"
            referencedColumns: ["id"]
          },
        ]
      }
      opd_visit_transactions: {
        Row: {
          created_at: string | null
          id: string
          opd_visit_id: string
          transaction_id: string
        }
        Insert: {
          created_at?: string | null
          id?: string
          opd_visit_id: string
          transaction_id: string
        }
        Update: {
          created_at?: string | null
          id?: string
          opd_visit_id?: string
          transaction_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "opd_visit_transactions_opd_visit_id_fkey"
            columns: ["opd_visit_id"]
            isOneToOne: false
            referencedRelation: "opd_visits"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opd_visit_transactions_transaction_id_fkey"
            columns: ["transaction_id"]
            isOneToOne: false
            referencedRelation: "transactions"
            referencedColumns: ["id"]
          },
        ]
      }
      opd_visits: {
        Row: {
          branch_id: string | null
          cancelled_at: string | null
          chief_complaint: string | null
          completed_at: string | null
          completed_by_username: string | null
          created_at: string | null
          created_by: string | null
          created_by_username: string | null
          id: string
          member_code: string
          member_id: string
          notes: string | null
          opd_id: string
          status: string
          visit_purpose: string | null
          void_reason: string | null
        }
        Insert: {
          branch_id?: string | null
          cancelled_at?: string | null
          chief_complaint?: string | null
          completed_at?: string | null
          completed_by_username?: string | null
          created_at?: string | null
          created_by?: string | null
          created_by_username?: string | null
          id?: string
          member_code: string
          member_id: string
          notes?: string | null
          opd_id: string
          status?: string
          visit_purpose?: string | null
          void_reason?: string | null
        }
        Update: {
          branch_id?: string | null
          cancelled_at?: string | null
          chief_complaint?: string | null
          completed_at?: string | null
          completed_by_username?: string | null
          created_at?: string | null
          created_by?: string | null
          created_by_username?: string | null
          id?: string
          member_code?: string
          member_id?: string
          notes?: string | null
          opd_id?: string
          status?: string
          visit_purpose?: string | null
          void_reason?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "opd_visits_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opd_visits_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opd_visits_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opd_visits_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members_with_age"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_channel_sub_types: {
        Row: {
          channel_id: string
          created_at: string | null
          id: string
          is_active: boolean
          name: string
        }
        Insert: {
          channel_id: string
          created_at?: string | null
          id?: string
          is_active?: boolean
          name: string
        }
        Update: {
          channel_id?: string
          created_at?: string | null
          id?: string
          is_active?: boolean
          name?: string
        }
        Relationships: [
          {
            foreignKeyName: "payment_channel_sub_types_channel_id_fkey"
            columns: ["channel_id"]
            isOneToOne: false
            referencedRelation: "payment_channels"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_channels: {
        Row: {
          created_at: string | null
          id: string
          is_active: boolean
          name: string
          sort_order: number
          sub_type: string | null
          type: string
        }
        Insert: {
          created_at?: string | null
          id?: string
          is_active?: boolean
          name: string
          sort_order?: number
          sub_type?: string | null
          type: string
        }
        Update: {
          created_at?: string | null
          id?: string
          is_active?: boolean
          name?: string
          sort_order?: number
          sub_type?: string | null
          type?: string
        }
        Relationships: []
      }
      payment_methods: {
        Row: {
          created_at: string | null
          id: string
          is_active: boolean | null
          name: string
          parent_id: string | null
          sort_order: number | null
        }
        Insert: {
          created_at?: string | null
          id?: string
          is_active?: boolean | null
          name: string
          parent_id?: string | null
          sort_order?: number | null
        }
        Update: {
          created_at?: string | null
          id?: string
          is_active?: boolean | null
          name?: string
          parent_id?: string | null
          sort_order?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "payment_methods_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "payment_methods"
            referencedColumns: ["id"]
          },
        ]
      }
      receipts: {
        Row: {
          amount_paid: number
          created_at: string | null
          created_by: string | null
          id: string
          invoice_id: string
          payment_method_id: string | null
          payment_sub_method_id: string | null
          receipt_no: string
        }
        Insert: {
          amount_paid: number
          created_at?: string | null
          created_by?: string | null
          id?: string
          invoice_id: string
          payment_method_id?: string | null
          payment_sub_method_id?: string | null
          receipt_no: string
        }
        Update: {
          amount_paid?: number
          created_at?: string | null
          created_by?: string | null
          id?: string
          invoice_id?: string
          payment_method_id?: string | null
          payment_sub_method_id?: string | null
          receipt_no?: string
        }
        Relationships: [
          {
            foreignKeyName: "receipts_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "receipts_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "receipts_payment_method_id_fkey"
            columns: ["payment_method_id"]
            isOneToOne: false
            referencedRelation: "payment_methods"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "receipts_payment_sub_method_id_fkey"
            columns: ["payment_sub_method_id"]
            isOneToOne: false
            referencedRelation: "payment_methods"
            referencedColumns: ["id"]
          },
        ]
      }
      role_dashboards: {
        Row: {
          dashboard_id: string
          role_id: string
        }
        Insert: {
          dashboard_id: string
          role_id: string
        }
        Update: {
          dashboard_id?: string
          role_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "role_dashboards_dashboard_id_fkey"
            columns: ["dashboard_id"]
            isOneToOne: false
            referencedRelation: "dashboards"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "role_dashboards_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "roles"
            referencedColumns: ["id"]
          },
        ]
      }
      roles: {
        Row: {
          created_at: string | null
          description: string | null
          id: string
          name: string
        }
        Insert: {
          created_at?: string | null
          description?: string | null
          id?: string
          name: string
        }
        Update: {
          created_at?: string | null
          description?: string | null
          id?: string
          name?: string
        }
        Relationships: []
      }
      sequences: {
        Row: {
          key: string
          last_val: number
        }
        Insert: {
          key: string
          last_val?: number
        }
        Update: {
          key?: string
          last_val?: number
        }
        Relationships: []
      }
      service_balance: {
        Row: {
          bundle_id: string | null
          contract_id: string | null
          contract_item_detail_id: string | null
          contract_item_id: string | null
          convert_reason: string | null
          converted_at: string | null
          converted_to_wallet: boolean
          created_at: string | null
          id: string
          is_voided: boolean
          member_id: string
          qty_locked: number
          qty_total: number
          qty_used: number
          sku_id: string
          transaction_id: string | null
          unit_value: number
          voided_at: string | null
        }
        Insert: {
          bundle_id?: string | null
          contract_id?: string | null
          contract_item_detail_id?: string | null
          contract_item_id?: string | null
          convert_reason?: string | null
          converted_at?: string | null
          converted_to_wallet?: boolean
          created_at?: string | null
          id?: string
          is_voided?: boolean
          member_id: string
          qty_locked?: number
          qty_total: number
          qty_used?: number
          sku_id: string
          transaction_id?: string | null
          unit_value?: number
          voided_at?: string | null
        }
        Update: {
          bundle_id?: string | null
          contract_id?: string | null
          contract_item_detail_id?: string | null
          contract_item_id?: string | null
          convert_reason?: string | null
          converted_at?: string | null
          converted_to_wallet?: boolean
          created_at?: string | null
          id?: string
          is_voided?: boolean
          member_id?: string
          qty_locked?: number
          qty_total?: number
          qty_used?: number
          sku_id?: string
          transaction_id?: string | null
          unit_value?: number
          voided_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "service_balance_bundle_id_fkey"
            columns: ["bundle_id"]
            isOneToOne: false
            referencedRelation: "bundles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_balance_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_balance_contract_item_detail_id_fkey"
            columns: ["contract_item_detail_id"]
            isOneToOne: false
            referencedRelation: "contract_item_details"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_balance_contract_item_id_fkey"
            columns: ["contract_item_id"]
            isOneToOne: false
            referencedRelation: "contract_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_balance_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_balance_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members_with_age"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_balance_sku_id_fkey"
            columns: ["sku_id"]
            isOneToOne: false
            referencedRelation: "skus"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_balance_transaction_id_fkey"
            columns: ["transaction_id"]
            isOneToOne: false
            referencedRelation: "transactions"
            referencedColumns: ["id"]
          },
        ]
      }
      service_task_groups: {
        Row: {
          created_at: string | null
          id: string
          is_active: boolean
          name: string
        }
        Insert: {
          created_at?: string | null
          id?: string
          is_active?: boolean
          name: string
        }
        Update: {
          created_at?: string | null
          id?: string
          is_active?: boolean
          name?: string
        }
        Relationships: []
      }
      service_tasks: {
        Row: {
          amount: number
          calc_by_qty_doctor: boolean
          calc_by_qty_therapist: boolean
          created_at: string | null
          group_id: string | null
          id: string
          is_active: boolean
          name: string
          unit: string
        }
        Insert: {
          amount?: number
          calc_by_qty_doctor?: boolean
          calc_by_qty_therapist?: boolean
          created_at?: string | null
          group_id?: string | null
          id?: string
          is_active?: boolean
          name: string
          unit?: string
        }
        Update: {
          amount?: number
          calc_by_qty_doctor?: boolean
          calc_by_qty_therapist?: boolean
          created_at?: string | null
          group_id?: string | null
          id?: string
          is_active?: boolean
          name?: string
          unit?: string
        }
        Relationships: [
          {
            foreignKeyName: "service_tasks_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "service_task_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      sku_categories: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          kind: string
          name: string
          sort_order: number
          unique_code: string | null
        }
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          kind?: string
          name: string
          sort_order?: number
          unique_code?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          kind?: string
          name?: string
          sort_order?: number
          unique_code?: string | null
        }
        Relationships: []
      }
      sku_groups: {
        Row: {
          category_id: string
          created_at: string
          id: string
          is_active: boolean
          kind: string
          name: string
          sort_order: number
          unique_code: string | null
        }
        Insert: {
          category_id: string
          created_at?: string
          id?: string
          is_active?: boolean
          kind?: string
          name: string
          sort_order?: number
          unique_code?: string | null
        }
        Update: {
          category_id?: string
          created_at?: string
          id?: string
          is_active?: boolean
          kind?: string
          name?: string
          sort_order?: number
          unique_code?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sku_groups_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "sku_categories"
            referencedColumns: ["id"]
          },
        ]
      }
      sku_service_tasks: {
        Row: {
          created_at: string | null
          id: string
          sku_id: string
          task_id: string
        }
        Insert: {
          created_at?: string | null
          id?: string
          sku_id: string
          task_id: string
        }
        Update: {
          created_at?: string | null
          id?: string
          sku_id?: string
          task_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sku_service_tasks_sku_id_fkey"
            columns: ["sku_id"]
            isOneToOne: false
            referencedRelation: "skus"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sku_service_tasks_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "service_tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      sku_types: {
        Row: {
          created_at: string
          group_id: string
          id: string
          is_active: boolean
          kind: string
          name: string
          sort_order: number
          unique_code: string | null
        }
        Insert: {
          created_at?: string
          group_id: string
          id?: string
          is_active?: boolean
          kind?: string
          name: string
          sort_order?: number
          unique_code?: string | null
        }
        Update: {
          created_at?: string
          group_id?: string
          id?: string
          is_active?: boolean
          kind?: string
          name?: string
          sort_order?: number
          unique_code?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sku_types_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "sku_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      sku_units: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          kind: string
          name: string
          sort_order: number
        }
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          kind: string
          name: string
          sort_order?: number
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          kind?: string
          name?: string
          sort_order?: number
        }
        Relationships: []
      }
      skus: {
        Row: {
          category_id: string
          created_at: string
          display_name: string
          group_id: string
          id: string
          internal_id: string | null
          is_active: boolean
          is_visible: boolean
          name: string
          notes: string | null
          price: number
          price_max: number | null
          price_type: string
          received_value: number | null
          service_id: string
          sku_kind: string
          type_id: string
          unit: string | null
          updated_at: string
          visible_from: string | null
          visible_until: string | null
        }
        Insert: {
          category_id: string
          created_at?: string
          display_name: string
          group_id: string
          id?: string
          internal_id?: string | null
          is_active?: boolean
          is_visible?: boolean
          name: string
          notes?: string | null
          price: number
          price_max?: number | null
          price_type?: string
          received_value?: number | null
          service_id: string
          sku_kind?: string
          type_id: string
          unit?: string | null
          updated_at?: string
          visible_from?: string | null
          visible_until?: string | null
        }
        Update: {
          category_id?: string
          created_at?: string
          display_name?: string
          group_id?: string
          id?: string
          internal_id?: string | null
          is_active?: boolean
          is_visible?: boolean
          name?: string
          notes?: string | null
          price?: number
          price_max?: number | null
          price_type?: string
          received_value?: number | null
          service_id?: string
          sku_kind?: string
          type_id?: string
          unit?: string | null
          updated_at?: string
          visible_from?: string | null
          visible_until?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "skus_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "sku_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "skus_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "sku_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "skus_type_id_fkey"
            columns: ["type_id"]
            isOneToOne: false
            referencedRelation: "sku_types"
            referencedColumns: ["id"]
          },
        ]
      }
      transaction_branches: {
        Row: {
          amount_thb: number | null
          branch_code: string
          branch_id: string
          branch_name: string
          created_at: string | null
          id: string
          share_pct: number
          transaction_id: string
        }
        Insert: {
          amount_thb?: number | null
          branch_code: string
          branch_id: string
          branch_name: string
          created_at?: string | null
          id?: string
          share_pct?: number
          transaction_id: string
        }
        Update: {
          amount_thb?: number | null
          branch_code?: string
          branch_id?: string
          branch_name?: string
          created_at?: string | null
          id?: string
          share_pct?: number
          transaction_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "transaction_branches_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transaction_branches_transaction_id_fkey"
            columns: ["transaction_id"]
            isOneToOne: false
            referencedRelation: "transactions"
            referencedColumns: ["id"]
          },
        ]
      }
      transaction_consult: {
        Row: {
          consult_fee: number | null
          created_at: string | null
          id: string
          share_pct: number
          split_amount: number | null
          staff_id: string | null
          staff_name: string
          transaction_id: string
        }
        Insert: {
          consult_fee?: number | null
          created_at?: string | null
          id?: string
          share_pct?: number
          split_amount?: number | null
          staff_id?: string | null
          staff_name: string
          transaction_id: string
        }
        Update: {
          consult_fee?: number | null
          created_at?: string | null
          id?: string
          share_pct?: number
          split_amount?: number | null
          staff_id?: string | null
          staff_name?: string
          transaction_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "transaction_consult_staff_id_fkey"
            columns: ["staff_id"]
            isOneToOne: false
            referencedRelation: "clinic_staff"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transaction_consult_transaction_id_fkey"
            columns: ["transaction_id"]
            isOneToOne: false
            referencedRelation: "transactions"
            referencedColumns: ["id"]
          },
        ]
      }
      transaction_date_edit_logs: {
        Row: {
          edit_round: number
          edited_at: string
          edited_by_user_id: string | null
          edited_by_username: string
          id: string
          new_date: string
          old_date: string
          transaction_id: string
          transaction_no: string
        }
        Insert: {
          edit_round: number
          edited_at?: string
          edited_by_user_id?: string | null
          edited_by_username: string
          id?: string
          new_date: string
          old_date: string
          transaction_id: string
          transaction_no: string
        }
        Update: {
          edit_round?: number
          edited_at?: string
          edited_by_user_id?: string | null
          edited_by_username?: string
          id?: string
          new_date?: string
          old_date?: string
          transaction_id?: string
          transaction_no?: string
        }
        Relationships: [
          {
            foreignKeyName: "transaction_date_edit_logs_transaction_id_fkey"
            columns: ["transaction_id"]
            isOneToOne: false
            referencedRelation: "transactions"
            referencedColumns: ["id"]
          },
        ]
      }
      transaction_item_staff: {
        Row: {
          agency_id: string | null
          amount_thb: number | null
          created_at: string | null
          id: string
          role: string
          share_pct: number
          staff_id: string | null
          staff_name: string
          transaction_item_id: string
        }
        Insert: {
          agency_id?: string | null
          amount_thb?: number | null
          created_at?: string | null
          id?: string
          role: string
          share_pct?: number
          staff_id?: string | null
          staff_name: string
          transaction_item_id: string
        }
        Update: {
          agency_id?: string | null
          amount_thb?: number | null
          created_at?: string | null
          id?: string
          role?: string
          share_pct?: number
          staff_id?: string | null
          staff_name?: string
          transaction_item_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "transaction_item_staff_agency_id_fkey"
            columns: ["agency_id"]
            isOneToOne: false
            referencedRelation: "agencies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transaction_item_staff_staff_id_fkey"
            columns: ["staff_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transaction_item_staff_transaction_item_id_fkey"
            columns: ["transaction_item_id"]
            isOneToOne: false
            referencedRelation: "transaction_items"
            referencedColumns: ["id"]
          },
        ]
      }
      transaction_items: {
        Row: {
          bundle_code: string | null
          bundle_id: string | null
          cash_ratio: number | null
          category_name: string | null
          created_at: string | null
          display_name: string | null
          group_name: string | null
          id: string
          item_discount: number
          net_amount: number
          payment_cash: number | null
          payment_deposit: number | null
          qty: number
          service_id: string
          sku_id: string | null
          sku_kind: string | null
          sku_name: string
          subtotal: number
          transaction_id: string
          type_name: string | null
          unit: string | null
          unit_price: number
        }
        Insert: {
          bundle_code?: string | null
          bundle_id?: string | null
          cash_ratio?: number | null
          category_name?: string | null
          created_at?: string | null
          display_name?: string | null
          group_name?: string | null
          id?: string
          item_discount?: number
          net_amount?: number
          payment_cash?: number | null
          payment_deposit?: number | null
          qty?: number
          service_id: string
          sku_id?: string | null
          sku_kind?: string | null
          sku_name: string
          subtotal: number
          transaction_id: string
          type_name?: string | null
          unit?: string | null
          unit_price: number
        }
        Update: {
          bundle_code?: string | null
          bundle_id?: string | null
          cash_ratio?: number | null
          category_name?: string | null
          created_at?: string | null
          display_name?: string | null
          group_name?: string | null
          id?: string
          item_discount?: number
          net_amount?: number
          payment_cash?: number | null
          payment_deposit?: number | null
          qty?: number
          service_id?: string
          sku_id?: string | null
          sku_kind?: string | null
          sku_name?: string
          subtotal?: number
          transaction_id?: string
          type_name?: string | null
          unit?: string | null
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "transaction_items_bundle_id_fkey"
            columns: ["bundle_id"]
            isOneToOne: false
            referencedRelation: "bundles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transaction_items_sku_id_fkey"
            columns: ["sku_id"]
            isOneToOne: false
            referencedRelation: "skus"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transaction_items_transaction_id_fkey"
            columns: ["transaction_id"]
            isOneToOne: false
            referencedRelation: "transactions"
            referencedColumns: ["id"]
          },
        ]
      }
      transaction_payments: {
        Row: {
          amount: number
          channel_name: string
          channel_type: string
          complimentary_type_id: string | null
          complimentary_type_name: string | null
          created_at: string | null
          id: string
          is_complimentary: boolean
          payment_channel_id: string | null
          sub_type: string | null
          transaction_id: string
        }
        Insert: {
          amount?: number
          channel_name: string
          channel_type: string
          complimentary_type_id?: string | null
          complimentary_type_name?: string | null
          created_at?: string | null
          id?: string
          is_complimentary?: boolean
          payment_channel_id?: string | null
          sub_type?: string | null
          transaction_id: string
        }
        Update: {
          amount?: number
          channel_name?: string
          channel_type?: string
          complimentary_type_id?: string | null
          complimentary_type_name?: string | null
          created_at?: string | null
          id?: string
          is_complimentary?: boolean
          payment_channel_id?: string | null
          sub_type?: string | null
          transaction_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "transaction_payments_complimentary_type_id_fkey"
            columns: ["complimentary_type_id"]
            isOneToOne: false
            referencedRelation: "complimentary_types"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transaction_payments_payment_channel_id_fkey"
            columns: ["payment_channel_id"]
            isOneToOne: false
            referencedRelation: "payment_channels"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transaction_payments_transaction_id_fkey"
            columns: ["transaction_id"]
            isOneToOne: false
            referencedRelation: "transactions"
            referencedColumns: ["id"]
          },
        ]
      }
      transactions: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          approved_by_username: string | null
          branch_id: string
          contract_no: string | null
          created_at: string | null
          created_by: string | null
          created_by_username: string | null
          discount: number
          id: string
          invoice_no: string | null
          member_id: string | null
          notes: string | null
          payment_breakdown: Json | null
          payment_method: string
          receipt_no: string | null
          seller_id: string | null
          seller_name: string | null
          status: string
          subtotal: number
          total: number
          transaction_no: string
          void_reason: string | null
          voided_at: string | null
          voided_by: string | null
        }
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          approved_by_username?: string | null
          branch_id: string
          contract_no?: string | null
          created_at?: string | null
          created_by?: string | null
          created_by_username?: string | null
          discount?: number
          id?: string
          invoice_no?: string | null
          member_id?: string | null
          notes?: string | null
          payment_breakdown?: Json | null
          payment_method: string
          receipt_no?: string | null
          seller_id?: string | null
          seller_name?: string | null
          status?: string
          subtotal?: number
          total?: number
          transaction_no: string
          void_reason?: string | null
          voided_at?: string | null
          voided_by?: string | null
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          approved_by_username?: string | null
          branch_id?: string
          contract_no?: string | null
          created_at?: string | null
          created_by?: string | null
          created_by_username?: string | null
          discount?: number
          id?: string
          invoice_no?: string | null
          member_id?: string | null
          notes?: string | null
          payment_breakdown?: Json | null
          payment_method?: string
          receipt_no?: string | null
          seller_id?: string | null
          seller_name?: string | null
          status?: string
          subtotal?: number
          total?: number
          transaction_no?: string
          void_reason?: string | null
          voided_at?: string | null
          voided_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "transactions_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members_with_age"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_seller_id_fkey"
            columns: ["seller_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_voided_by_fkey"
            columns: ["voided_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      user_change_logs: {
        Row: {
          changed_by: string
          created_at: string | null
          field_name: string
          id: string
          new_value: string | null
          old_value: string | null
          user_id: string
        }
        Insert: {
          changed_by: string
          created_at?: string | null
          field_name: string
          id?: string
          new_value?: string | null
          old_value?: string | null
          user_id: string
        }
        Update: {
          changed_by?: string
          created_at?: string | null
          field_name?: string
          id?: string
          new_value?: string | null
          old_value?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_change_logs_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      user_dashboard_layouts: {
        Row: {
          created_at: string | null
          dashboard_id: string
          id: string
          layout_config: Json | null
          sort_order: number
          user_id: string
        }
        Insert: {
          created_at?: string | null
          dashboard_id: string
          id?: string
          layout_config?: Json | null
          sort_order?: number
          user_id: string
        }
        Update: {
          created_at?: string | null
          dashboard_id?: string
          id?: string
          layout_config?: Json | null
          sort_order?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_dashboard_layouts_dashboard_id_fkey"
            columns: ["dashboard_id"]
            isOneToOne: false
            referencedRelation: "dashboards"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_dashboard_layouts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      user_dashboard_overrides: {
        Row: {
          dashboard_id: string
          user_id: string
        }
        Insert: {
          dashboard_id: string
          user_id: string
        }
        Update: {
          dashboard_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_dashboard_overrides_dashboard_id_fkey"
            columns: ["dashboard_id"]
            isOneToOne: false
            referencedRelation: "dashboards"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_dashboard_overrides_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      user_discount_tiers: {
        Row: {
          id: string
          max_discount_pct: number | null
          updated_at: string | null
          user_id: string
        }
        Insert: {
          id?: string
          max_discount_pct?: number | null
          updated_at?: string | null
          user_id: string
        }
        Update: {
          id?: string
          max_discount_pct?: number | null
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_discount_tiers_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      user_login_logs: {
        Row: {
          created_at: string | null
          email: string | null
          id: string
          ip_address: string | null
          success: boolean
          user_agent: string | null
          user_id: string | null
        }
        Insert: {
          created_at?: string | null
          email?: string | null
          id?: string
          ip_address?: string | null
          success?: boolean
          user_agent?: string | null
          user_id?: string | null
        }
        Update: {
          created_at?: string | null
          email?: string | null
          id?: string
          ip_address?: string | null
          success?: boolean
          user_agent?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "user_login_logs_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      user_permissions: {
        Row: {
          feature: string
          granted: boolean | null
          id: string
          user_id: string
        }
        Insert: {
          feature: string
          granted?: boolean | null
          id?: string
          user_id: string
        }
        Update: {
          feature?: string
          granted?: boolean | null
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_permissions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      users: {
        Row: {
          created_at: string | null
          default_branch_id: string | null
          email: string | null
          full_name: string
          id: string
          is_active: boolean | null
          last_login_at: string | null
          role_id: string | null
          staff_no: number
          username: string
        }
        Insert: {
          created_at?: string | null
          default_branch_id?: string | null
          email?: string | null
          full_name: string
          id: string
          is_active?: boolean | null
          last_login_at?: string | null
          role_id?: string | null
          staff_no?: number
          username: string
        }
        Update: {
          created_at?: string | null
          default_branch_id?: string | null
          email?: string | null
          full_name?: string
          id?: string
          is_active?: boolean | null
          last_login_at?: string | null
          role_id?: string | null
          staff_no?: number
          username?: string
        }
        Relationships: [
          {
            foreignKeyName: "users_default_branch_id_fkey"
            columns: ["default_branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "users_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "roles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      members_with_age: {
        Row: {
          address_amphoe: string | null
          address_lane: string | null
          address_moo: string | null
          address_no: string | null
          address_province: string | null
          address_road: string | null
          address_tambon: string | null
          address_zip: string | null
          age: number | null
          allergies: string | null
          appointment_channel: string | null
          branch_id: string | null
          created_at: string | null
          created_by: string | null
          created_by_username: string | null
          date_of_birth: string | null
          email: string | null
          facebook: string | null
          first_name: string | null
          gender: string | null
          id: string | null
          id_number: string | null
          last_name: string | null
          line_id: string | null
          medical_conditions: string | null
          member_code: string | null
          middle_name: string | null
          nationality: string | null
          nationality_type: string | null
          nickname: string | null
          phone: string | null
          phone_alt: string | null
          source_channel: string | null
          special_remarks: string | null
          updated_at: string | null
        }
        Insert: {
          address_amphoe?: string | null
          address_lane?: string | null
          address_moo?: string | null
          address_no?: string | null
          address_province?: string | null
          address_road?: string | null
          address_tambon?: string | null
          address_zip?: string | null
          age?: never
          allergies?: string | null
          appointment_channel?: string | null
          branch_id?: string | null
          created_at?: string | null
          created_by?: string | null
          created_by_username?: string | null
          date_of_birth?: string | null
          email?: string | null
          facebook?: string | null
          first_name?: string | null
          gender?: string | null
          id?: string | null
          id_number?: string | null
          last_name?: string | null
          line_id?: string | null
          medical_conditions?: string | null
          member_code?: string | null
          middle_name?: string | null
          nationality?: string | null
          nationality_type?: string | null
          nickname?: string | null
          phone?: string | null
          phone_alt?: string | null
          source_channel?: string | null
          special_remarks?: string | null
          updated_at?: string | null
        }
        Update: {
          address_amphoe?: string | null
          address_lane?: string | null
          address_moo?: string | null
          address_no?: string | null
          address_province?: string | null
          address_road?: string | null
          address_tambon?: string | null
          address_zip?: string | null
          age?: never
          allergies?: string | null
          appointment_channel?: string | null
          branch_id?: string | null
          created_at?: string | null
          created_by?: string | null
          created_by_username?: string | null
          date_of_birth?: string | null
          email?: string | null
          facebook?: string | null
          first_name?: string | null
          gender?: string | null
          id?: string | null
          id_number?: string | null
          last_name?: string | null
          line_id?: string | null
          medical_conditions?: string | null
          member_code?: string | null
          middle_name?: string | null
          nationality?: string | null
          nationality_type?: string | null
          nickname?: string | null
          phone?: string | null
          phone_alt?: string | null
          source_channel?: string | null
          special_remarks?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "members_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "members_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      create_pos_transaction: {
        Args: {
          p_branches: Json
          p_consult: Json
          p_items: Json
          p_payments: Json
          p_transaction: Json
        }
        Returns: Json
      }
      generate_contract_no: { Args: never; Returns: string }
      member_purchase_history: {
        Args: { p_member_id: string; p_from: string; p_to: string }
        Returns: Json
      }
      member_joborder_history: {
        Args: { p_member_id: string; p_from: string; p_to: string }
        Returns: Json
      }
      member_opd_history: {
        Args: { p_member_id: string; p_from: string; p_to: string }
        Returns: Json
      }
      member_opd_detail: {
        Args: { p_tx_ids: string[]; p_jo_ids: string[] }
        Returns: Json
      }
      generate_invoice_no: { Args: never; Returns: string }
      generate_job_order_no: { Args: never; Returns: string }
      generate_receipt_no: { Args: never; Returns: string }
      next_doc_no: {
        Args: { p_col: string; p_key: string; p_table: string }
        Returns: number
      }
      next_sequence: { Args: { p_key: string }; Returns: number }
      rpc_service_balance_lock: {
        Args: { p_qty: number; p_service_balance_id: string }
        Returns: boolean
      }
      rpc_service_balance_qty_update: {
        Args: {
          p_qty_locked_delta: number
          p_qty_used_delta: number
          p_service_balance_id: string
        }
        Returns: undefined
      }
      rpc_wallet_deduct: {
        Args: {
          p_amount: number
          p_member_id: string
          p_transaction_id: string
        }
        Returns: undefined
      }
      rpc_wallet_topup: {
        Args: {
          p_amount: number
          p_member_id: string
          p_transaction_id: string
        }
        Returns: undefined
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
