
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "account_entries": {
                  Row: {
                    "account_id": string,"ad_spend_id": string | null,"amount": number,"category_id": string | null,"contact_id": string | null,"created_at": string,"created_by": string | null,"direction": string,"expense_id": string | null,"fx_rate": number | null,"id": string,"legacy_mapping_id": string | null,"note": string | null,"occurred_on": string,"reverses_entry_id": string | null,"transfer_id": string | null,"updated_at": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "account_id": string,"ad_spend_id"?: string | null,"amount": number,"category_id"?: string | null,"contact_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"direction": string,"expense_id"?: string | null,"fx_rate"?: number | null,"id"?: string,"legacy_mapping_id"?: string | null,"note"?: string | null,"occurred_on": string,"reverses_entry_id"?: string | null,"transfer_id"?: string | null,"updated_at"?: string,"workspace_id": string
                  }
                  Update: {
                    "account_id"?: string,"ad_spend_id"?: string | null,"amount"?: number,"category_id"?: string | null,"contact_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"direction"?: string,"expense_id"?: string | null,"fx_rate"?: number | null,"id"?: string,"legacy_mapping_id"?: string | null,"note"?: string | null,"occurred_on"?: string,"reverses_entry_id"?: string | null,"transfer_id"?: string | null,"updated_at"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "account_entries_workspace_id_account_id_fkey"
      columns: ["workspace_id","account_id"]
isOneToOne: false
      referencedRelation: "account_balances"
      referencedColumns: ["workspace_id","account_id"]
    },{
      foreignKeyName: "account_entries_workspace_id_account_id_fkey"
      columns: ["workspace_id","account_id"]
isOneToOne: false
      referencedRelation: "accounts"
      referencedColumns: ["workspace_id","id"]
    },{
      foreignKeyName: "account_entries_workspace_id_ad_spend_id_fkey"
      columns: ["workspace_id","ad_spend_id"]
isOneToOne: true
      referencedRelation: "ad_spend_daily"
      referencedColumns: ["workspace_id","id"]
    },{
      foreignKeyName: "account_entries_workspace_id_category_id_fkey"
      columns: ["workspace_id","category_id"]
isOneToOne: false
      referencedRelation: "options"
      referencedColumns: ["workspace_id","id"]
    },{
      foreignKeyName: "account_entries_workspace_id_contact_id_fkey"
      columns: ["workspace_id","contact_id"]
isOneToOne: false
      referencedRelation: "contacts"
      referencedColumns: ["workspace_id","id"]
    },{
      foreignKeyName: "account_entries_workspace_id_expense_id_fkey"
      columns: ["workspace_id","expense_id"]
isOneToOne: true
      referencedRelation: "expenses"
      referencedColumns: ["workspace_id","id"]
    },{
      foreignKeyName: "account_entries_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "account_entries_workspace_id_legacy_mapping_id_fkey"
      columns: ["workspace_id","legacy_mapping_id"]
isOneToOne: false
      referencedRelation: "account_legacy_mappings"
      referencedColumns: ["workspace_id","id"]
    },{
      foreignKeyName: "account_entries_workspace_id_reverses_entry_id_fkey"
      columns: ["workspace_id","reverses_entry_id"]
isOneToOne: true
      referencedRelation: "account_entries"
      referencedColumns: ["workspace_id","id"]
    }
                  ]
                },"account_entry_requests": {
                  Row: {
                    "created_at": string,"id": string,"input": NonNullable<Json>,"request_key": string,"result": string,"updated_at": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"input": NonNullable<Json>,"request_key": string,"result": string,"updated_at"?: string,"workspace_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"input"?: NonNullable<Json>,"request_key"?: string,"result"?: string,"updated_at"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "account_entry_requests_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"account_legacy_mappings": {
                  Row: {
                    "created_at": string,"created_by": string | null,"destination_id": string,"evidence": NonNullable<Json>,"id": string,"legacy_account_id": string,"previous_mapping_id": string | null,"superseded_at": string | null,"updated_at": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"destination_id": string,"evidence": NonNullable<Json>,"id"?: string,"legacy_account_id": string,"previous_mapping_id"?: string | null,"superseded_at"?: string | null,"updated_at"?: string,"workspace_id": string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"destination_id"?: string,"evidence"?: NonNullable<Json>,"id"?: string,"legacy_account_id"?: string,"previous_mapping_id"?: string | null,"superseded_at"?: string | null,"updated_at"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "account_legacy_mappings_workspace_id_destination_id_fkey"
      columns: ["workspace_id","destination_id"]
isOneToOne: false
      referencedRelation: "account_balances"
      referencedColumns: ["workspace_id","account_id"]
    },{
      foreignKeyName: "account_legacy_mappings_workspace_id_destination_id_fkey"
      columns: ["workspace_id","destination_id"]
isOneToOne: false
      referencedRelation: "accounts"
      referencedColumns: ["workspace_id","id"]
    },{
      foreignKeyName: "account_legacy_mappings_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "account_legacy_mappings_workspace_id_legacy_account_id_fkey"
      columns: ["workspace_id","legacy_account_id"]
isOneToOne: false
      referencedRelation: "account_balances"
      referencedColumns: ["workspace_id","account_id"]
    },{
      foreignKeyName: "account_legacy_mappings_workspace_id_legacy_account_id_fkey"
      columns: ["workspace_id","legacy_account_id"]
isOneToOne: false
      referencedRelation: "accounts"
      referencedColumns: ["workspace_id","id"]
    },{
      foreignKeyName: "account_legacy_mappings_workspace_id_previous_mapping_id_fkey"
      columns: ["workspace_id","previous_mapping_id"]
isOneToOne: false
      referencedRelation: "account_legacy_mappings"
      referencedColumns: ["workspace_id","id"]
    }
                  ]
                },"account_topups": {
                  Row: {
                    "account_id": string,"amount": number,"created_at": string,"created_by": string | null,"id": string,"note": string | null,"occurred_on": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "account_id": string,"amount": number,"created_at"?: string,"created_by"?: string | null,"id"?: string,"note"?: string | null,"occurred_on"?: string,"workspace_id": string
                  }
                  Update: {
                    "account_id"?: string,"amount"?: number,"created_at"?: string,"created_by"?: string | null,"id"?: string,"note"?: string | null,"occurred_on"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "account_topups_account_id_fkey"
      columns: ["account_id"]
isOneToOne: false
      referencedRelation: "account_balances"
      referencedColumns: ["account_id"]
    },{
      foreignKeyName: "account_topups_account_id_fkey"
      columns: ["account_id"]
isOneToOne: false
      referencedRelation: "accounts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "account_topups_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"accounts": {
                  Row: {
                    "created_at": string,"created_by": string | null,"currency": Database["public"]['Enums']["currency_code"],"id": string,"is_active": boolean,"kind": string | null,"legacy_posted": boolean,"low_balance_threshold": number,"name": string,"opening_balance": number,"updated_at": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"currency"?: Database["public"]['Enums']["currency_code"],"id"?: string,"is_active"?: boolean,"kind"?: string | null,"legacy_posted"?: boolean,"low_balance_threshold"?: number,"name": string,"opening_balance"?: number,"updated_at"?: string,"workspace_id": string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"currency"?: Database["public"]['Enums']["currency_code"],"id"?: string,"is_active"?: boolean,"kind"?: string | null,"legacy_posted"?: boolean,"low_balance_threshold"?: number,"name"?: string,"opening_balance"?: number,"updated_at"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "accounts_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"ad_spend_daily": {
                  Row: {
                    "account_id": string | null,"amount": number,"amount_dzd": number | null,"created_at": string,"created_by": string | null,"currency": Database["public"]['Enums']["currency_code"],"fx_rate": number,"id": string,"kind": Database["public"]['Enums']["ad_kind"],"product_id": string,"spent_on": string,"updated_at": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "account_id"?: string | null,"amount": number,"amount_dzd"?: never,"created_at"?: string,"created_by"?: string | null,"currency"?: Database["public"]['Enums']["currency_code"],"fx_rate"?: number,"id"?: string,"kind"?: Database["public"]['Enums']["ad_kind"],"product_id": string,"spent_on"?: string,"updated_at"?: string,"workspace_id": string
                  }
                  Update: {
                    "account_id"?: string | null,"amount"?: number,"amount_dzd"?: never,"created_at"?: string,"created_by"?: string | null,"currency"?: Database["public"]['Enums']["currency_code"],"fx_rate"?: number,"id"?: string,"kind"?: Database["public"]['Enums']["ad_kind"],"product_id"?: string,"spent_on"?: string,"updated_at"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "ad_spend_daily_account_id_fkey"
      columns: ["account_id"]
isOneToOne: false
      referencedRelation: "account_balances"
      referencedColumns: ["account_id"]
    },{
      foreignKeyName: "ad_spend_daily_account_id_fkey"
      columns: ["account_id"]
isOneToOne: false
      referencedRelation: "accounts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ad_spend_daily_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "product_stats"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ad_spend_daily_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "product_stock_stages"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "ad_spend_daily_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "product_stock_v"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "ad_spend_daily_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "product_variant_stock_v"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "ad_spend_daily_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ad_spend_daily_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ad_spend_workspace_account_fkey"
      columns: ["workspace_id","account_id"]
isOneToOne: false
      referencedRelation: "account_balances"
      referencedColumns: ["workspace_id","account_id"]
    },{
      foreignKeyName: "ad_spend_workspace_account_fkey"
      columns: ["workspace_id","account_id"]
isOneToOne: false
      referencedRelation: "accounts"
      referencedColumns: ["workspace_id","id"]
    }
                  ]
                },"audit_log": {
                  Row: {
                    "action": string,"actor": string | null,"created_at": string,"id": number,"new_row": Json | null,"old_row": Json | null,"row_id": string | null,"table_name": string,"workspace_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor"?: string | null,"created_at"?: string,"id"?: never,"new_row"?: Json | null,"old_row"?: Json | null,"row_id"?: string | null,"table_name": string,"workspace_id"?: string | null
                  }
                  Update: {
                    "action"?: string,"actor"?: string | null,"created_at"?: string,"id"?: never,"new_row"?: Json | null,"old_row"?: Json | null,"row_id"?: string | null,"table_name"?: string,"workspace_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "audit_log_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"cash_collections": {
                  Row: {
                    "amount_dzd": number,"collected_on": string,"created_at": string,"created_by": string | null,"deposited_on": string | null,"id": string,"note": string | null,"order_id": string | null,"reference": string | null,"status": Database["public"]['Enums']["cash_status"],"updated_at": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_dzd": number,"collected_on"?: string,"created_at"?: string,"created_by"?: string | null,"deposited_on"?: string | null,"id"?: string,"note"?: string | null,"order_id"?: string | null,"reference"?: string | null,"status"?: Database["public"]['Enums']["cash_status"],"updated_at"?: string,"workspace_id": string
                  }
                  Update: {
                    "amount_dzd"?: number,"collected_on"?: string,"created_at"?: string,"created_by"?: string | null,"deposited_on"?: string | null,"id"?: string,"note"?: string | null,"order_id"?: string | null,"reference"?: string | null,"status"?: Database["public"]['Enums']["cash_status"],"updated_at"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "cash_collections_order_ws_fkey"
      columns: ["order_id","workspace_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id","workspace_id"]
    },{
      foreignKeyName: "cash_collections_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"checkout_sessions": {
                  Row: {
                    "block_id": string,"buyer": NonNullable<Json>,"converted_at": string | null,"converted_order_id": string | null,"created_at": string,"id": string,"ip": unknown,"page_slug": string,"product_id": string | null,"quote": NonNullable<Json>,"reason": string,"request_digest": string,"request_id": string,"status": string,"store_id": string,"updated_at": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "block_id": string,"buyer": NonNullable<Json>,"converted_at"?: string | null,"converted_order_id"?: string | null,"created_at"?: string,"id"?: string,"ip": unknown,"page_slug": string,"product_id"?: string | null,"quote": NonNullable<Json>,"reason"?: string,"request_digest": string,"request_id": string,"status"?: string,"store_id": string,"updated_at"?: string,"workspace_id": string
                  }
                  Update: {
                    "block_id"?: string,"buyer"?: NonNullable<Json>,"converted_at"?: string | null,"converted_order_id"?: string | null,"created_at"?: string,"id"?: string,"ip"?: unknown,"page_slug"?: string,"product_id"?: string | null,"quote"?: NonNullable<Json>,"reason"?: string,"request_digest"?: string,"request_id"?: string,"status"?: string,"store_id"?: string,"updated_at"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "checkout_sessions_block_id_store_id_workspace_id_fkey"
      columns: ["block_id","store_id","workspace_id"]
isOneToOne: false
      referencedRelation: "store_ip_blocks"
      referencedColumns: ["id","store_id","workspace_id"]
    },{
      foreignKeyName: "checkout_sessions_converted_order_id_store_id_workspace_id_fkey"
      columns: ["converted_order_id","store_id","workspace_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id","store_id","workspace_id"]
    },{
      foreignKeyName: "checkout_sessions_product_id_workspace_id_fkey"
      columns: ["product_id","workspace_id"]
isOneToOne: false
      referencedRelation: "product_stats"
      referencedColumns: ["id","workspace_id"]
    },{
      foreignKeyName: "checkout_sessions_product_id_workspace_id_fkey"
      columns: ["product_id","workspace_id"]
isOneToOne: false
      referencedRelation: "product_stock_stages"
      referencedColumns: ["product_id","workspace_id"]
    },{
      foreignKeyName: "checkout_sessions_product_id_workspace_id_fkey"
      columns: ["product_id","workspace_id"]
isOneToOne: false
      referencedRelation: "product_stock_v"
      referencedColumns: ["product_id","workspace_id"]
    },{
      foreignKeyName: "checkout_sessions_product_id_workspace_id_fkey"
      columns: ["product_id","workspace_id"]
isOneToOne: false
      referencedRelation: "product_variant_stock_v"
      referencedColumns: ["product_id","workspace_id"]
    },{
      foreignKeyName: "checkout_sessions_product_id_workspace_id_fkey"
      columns: ["product_id","workspace_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id","workspace_id"]
    },{
      foreignKeyName: "checkout_sessions_store_id_workspace_id_fkey"
      columns: ["store_id","workspace_id"]
isOneToOne: false
      referencedRelation: "stores"
      referencedColumns: ["id","workspace_id"]
    },{
      foreignKeyName: "checkout_sessions_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"contacts": {
                  Row: {
                    "created_at": string,"id": string,"location": string | null,"name": string,"notes": string | null,"phones": (string)[],"type": Database["public"]['Enums']["supplier_type"],"updated_at": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"location"?: string | null,"name": string,"notes"?: string | null,"phones"?: (string)[],"type": Database["public"]['Enums']["supplier_type"],"updated_at"?: string,"workspace_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"location"?: string | null,"name"?: string,"notes"?: string | null,"phones"?: (string)[],"type"?: Database["public"]['Enums']["supplier_type"],"updated_at"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "contacts_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"customers": {
                  Row: {
                    "address": string | null,"commune": string | null,"created_at": string,"id": string,"name": string,"notes": string | null,"phone": string,"phone_raw": string | null,"updated_at": string,"wilaya_code": number | null,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string | null,"commune"?: string | null,"created_at"?: string,"id"?: string,"name": string,"notes"?: string | null,"phone": string,"phone_raw"?: string | null,"updated_at"?: string,"wilaya_code"?: number | null,"workspace_id": string
                  }
                  Update: {
                    "address"?: string | null,"commune"?: string | null,"created_at"?: string,"id"?: string,"name"?: string,"notes"?: string | null,"phone"?: string,"phone_raw"?: string | null,"updated_at"?: string,"wilaya_code"?: number | null,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "customers_wilaya_code_fkey"
      columns: ["wilaya_code"]
isOneToOne: false
      referencedRelation: "wilayas"
      referencedColumns: ["code"]
    },{
      foreignKeyName: "customers_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"dispatch_alert_attempts": {
                  Row: {
                    "alert_id": string,"attempt_number": number,"error_code": string | null,"finished_at": string | null,"id": string,"lease_token": string,"outcome": string,"response_status": number | null,"started_at": string,"updated_at": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "alert_id": string,"attempt_number": number,"error_code"?: string | null,"finished_at"?: string | null,"id"?: string,"lease_token": string,"outcome"?: string,"response_status"?: number | null,"started_at"?: string,"updated_at"?: string,"workspace_id": string
                  }
                  Update: {
                    "alert_id"?: string,"attempt_number"?: number,"error_code"?: string | null,"finished_at"?: string | null,"id"?: string,"lease_token"?: string,"outcome"?: string,"response_status"?: number | null,"started_at"?: string,"updated_at"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "dispatch_alert_attempts_alert_id_workspace_id_fkey"
      columns: ["alert_id","workspace_id"]
isOneToOne: false
      referencedRelation: "dispatch_alerts"
      referencedColumns: ["id","workspace_id"]
    },{
      foreignKeyName: "dispatch_alert_attempts_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"dispatch_alerts": {
                  Row: {
                    "attempt_count": number,"claim_state": string,"created_at": string,"delivered_at": string | null,"destination_key": string,"id": string,"kind": string,"lease_token": string | null,"leased_until": string | null,"max_attempts": number,"next_attempt_at": string,"operation_id": string,"order_id": string,"retry_base_seconds": number,"status": string,"updated_at": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attempt_count"?: number,"claim_state": string,"created_at"?: string,"delivered_at"?: string | null,"destination_key": string,"id"?: string,"kind": string,"lease_token"?: string | null,"leased_until"?: string | null,"max_attempts": number,"next_attempt_at"?: string,"operation_id": string,"order_id": string,"retry_base_seconds": number,"status"?: string,"updated_at"?: string,"workspace_id": string
                  }
                  Update: {
                    "attempt_count"?: number,"claim_state"?: string,"created_at"?: string,"delivered_at"?: string | null,"destination_key"?: string,"id"?: string,"kind"?: string,"lease_token"?: string | null,"leased_until"?: string | null,"max_attempts"?: number,"next_attempt_at"?: string,"operation_id"?: string,"order_id"?: string,"retry_base_seconds"?: number,"status"?: string,"updated_at"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "dispatch_alerts_operation_id_fkey"
      columns: ["operation_id"]
isOneToOne: false
      referencedRelation: "shipment_dispatch_claims"
      referencedColumns: ["operation_id"]
    },{
      foreignKeyName: "dispatch_alerts_order_id_workspace_id_fkey"
      columns: ["order_id","workspace_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id","workspace_id"]
    },{
      foreignKeyName: "dispatch_alerts_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"dispatch_monitor_settings": {
                  Row: {
                    "created_at": string,"destination": string,"enabled": boolean,"escalate_after_seconds": number,"escalation_destination": string | null,"max_attempts": number,"retry_base_seconds": number,"stale_after_seconds": number,"uncertain_after_seconds": number,"updated_at": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"destination": string,"enabled"?: boolean,"escalate_after_seconds"?: number,"escalation_destination"?: string | null,"max_attempts"?: number,"retry_base_seconds"?: number,"stale_after_seconds"?: number,"uncertain_after_seconds"?: number,"updated_at"?: string,"workspace_id": string
                  }
                  Update: {
                    "created_at"?: string,"destination"?: string,"enabled"?: boolean,"escalate_after_seconds"?: number,"escalation_destination"?: string | null,"max_attempts"?: number,"retry_base_seconds"?: number,"stale_after_seconds"?: number,"uncertain_after_seconds"?: number,"updated_at"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "dispatch_monitor_settings_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: true
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"exchange_rates": {
                  Row: {
                    "created_at": string,"currency": Database["public"]['Enums']["currency_code"],"id": string,"rate_dzd": number,"valid_from": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"currency": Database["public"]['Enums']["currency_code"],"id"?: string,"rate_dzd": number,"valid_from"?: string,"workspace_id": string
                  }
                  Update: {
                    "created_at"?: string,"currency"?: Database["public"]['Enums']["currency_code"],"id"?: string,"rate_dzd"?: number,"valid_from"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "exchange_rates_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"expenses": {
                  Row: {
                    "account_id": string | null,"amount": number,"amount_dzd": number | null,"category": Database["public"]['Enums']["expense_category"],"contact_id": string | null,"created_at": string,"created_by": string | null,"currency": Database["public"]['Enums']["currency_code"],"fx_rate": number,"id": string,"note": string | null,"product_id": string | null,"spent_on": string,"subcategory_option_id": string | null,"updated_at": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "account_id"?: string | null,"amount": number,"amount_dzd"?: never,"category": Database["public"]['Enums']["expense_category"],"contact_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"currency"?: Database["public"]['Enums']["currency_code"],"fx_rate"?: number,"id"?: string,"note"?: string | null,"product_id"?: string | null,"spent_on"?: string,"subcategory_option_id"?: string | null,"updated_at"?: string,"workspace_id": string
                  }
                  Update: {
                    "account_id"?: string | null,"amount"?: number,"amount_dzd"?: never,"category"?: Database["public"]['Enums']["expense_category"],"contact_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"currency"?: Database["public"]['Enums']["currency_code"],"fx_rate"?: number,"id"?: string,"note"?: string | null,"product_id"?: string | null,"spent_on"?: string,"subcategory_option_id"?: string | null,"updated_at"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "expenses_account_id_fkey"
      columns: ["account_id"]
isOneToOne: false
      referencedRelation: "account_balances"
      referencedColumns: ["account_id"]
    },{
      foreignKeyName: "expenses_account_id_fkey"
      columns: ["account_id"]
isOneToOne: false
      referencedRelation: "accounts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "expenses_contact_fk"
      columns: ["contact_id"]
isOneToOne: false
      referencedRelation: "contacts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "expenses_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "product_stats"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "expenses_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "product_stock_stages"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "expenses_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "product_stock_v"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "expenses_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "product_variant_stock_v"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "expenses_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "expenses_subcategory_option_id_fkey"
      columns: ["subcategory_option_id"]
isOneToOne: false
      referencedRelation: "options"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "expenses_workspace_account_fkey"
      columns: ["workspace_id","account_id"]
isOneToOne: false
      referencedRelation: "account_balances"
      referencedColumns: ["workspace_id","account_id"]
    },{
      foreignKeyName: "expenses_workspace_account_fkey"
      columns: ["workspace_id","account_id"]
isOneToOne: false
      referencedRelation: "accounts"
      referencedColumns: ["workspace_id","id"]
    },{
      foreignKeyName: "expenses_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"fixed_fees": {
                  Row: {
                    "amount": number,"amount_dzd": number | null,"created_at": string,"currency": Database["public"]['Enums']["currency_code"],"fx_rate": number,"id": string,"is_active": boolean,"label": string,"updated_at": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"amount_dzd"?: never,"created_at"?: string,"currency"?: Database["public"]['Enums']["currency_code"],"fx_rate"?: number,"id"?: string,"is_active"?: boolean,"label": string,"updated_at"?: string,"workspace_id": string
                  }
                  Update: {
                    "amount"?: number,"amount_dzd"?: never,"created_at"?: string,"currency"?: Database["public"]['Enums']["currency_code"],"fx_rate"?: number,"id"?: string,"is_active"?: boolean,"label"?: string,"updated_at"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "fixed_fees_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"integration_configs": {
                  Row: {
                    "config": NonNullable<Json>,"is_active": boolean,"last_event_at": string | null,"provider": Database["public"]['Enums']["integration_provider"],"secret": string | null,"updated_at": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "config"?: NonNullable<Json>,"is_active"?: boolean,"last_event_at"?: string | null,"provider": Database["public"]['Enums']["integration_provider"],"secret"?: string | null,"updated_at"?: string,"workspace_id": string
                  }
                  Update: {
                    "config"?: NonNullable<Json>,"is_active"?: boolean,"last_event_at"?: string | null,"provider"?: Database["public"]['Enums']["integration_provider"],"secret"?: string | null,"updated_at"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "integration_configs_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"meeting_objectives": {
                  Row: {
                    "carried_forward": boolean,"carried_from": string | null,"content": string,"created_at": string,"id": string,"is_deferred": boolean,"is_done": boolean,"meeting_id": string,"position": number
                  }
                  ComputedFields: never
                  Insert: {
                    "carried_forward"?: boolean,"carried_from"?: string | null,"content": string,"created_at"?: string,"id"?: string,"is_deferred"?: boolean,"is_done"?: boolean,"meeting_id": string,"position"?: number
                  }
                  Update: {
                    "carried_forward"?: boolean,"carried_from"?: string | null,"content"?: string,"created_at"?: string,"id"?: string,"is_deferred"?: boolean,"is_done"?: boolean,"meeting_id"?: string,"position"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "meeting_objectives_carried_from_fkey"
      columns: ["carried_from"]
isOneToOne: false
      referencedRelation: "meeting_objectives"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "meeting_objectives_meeting_id_fkey"
      columns: ["meeting_id"]
isOneToOne: false
      referencedRelation: "meetings"
      referencedColumns: ["id"]
    }
                  ]
                },"meetings": {
                  Row: {
                    "attendees": (string)[],"created_at": string,"created_by": string | null,"id": string,"notes": string | null,"scheduled_at": string,"status": Database["public"]['Enums']["meeting_status"],"title": string,"updated_at": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attendees"?: (string)[],"created_at"?: string,"created_by"?: string | null,"id"?: string,"notes"?: string | null,"scheduled_at": string,"status"?: Database["public"]['Enums']["meeting_status"],"title"?: string,"updated_at"?: string,"workspace_id": string
                  }
                  Update: {
                    "attendees"?: (string)[],"created_at"?: string,"created_by"?: string | null,"id"?: string,"notes"?: string | null,"scheduled_at"?: string,"status"?: Database["public"]['Enums']["meeting_status"],"title"?: string,"updated_at"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "meetings_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"notification_channels": {
                  Row: {
                    "chat_id": string,"last_help_at": string | null,"updated_at": string,"user_id": string,"verified_at": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "chat_id": string,"last_help_at"?: string | null,"updated_at"?: string,"user_id": string,"verified_at"?: string,"workspace_id": string
                  }
                  Update: {
                    "chat_id"?: string,"last_help_at"?: string | null,"updated_at"?: string,"user_id"?: string,"verified_at"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notification_channels_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["user_id"]
    },{
      foreignKeyName: "notification_channels_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"notification_deliveries": {
                  Row: {
                    "attempts": number,"channel": string,"data": NonNullable<Json>,"event_key": string,"id": string,"last_error": string | null,"lease": string | null,"lease_until": string | null,"locale": string,"next_attempt": string,"notification_id": string | null,"status": string,"updated_at": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts"?: number,"channel": string,"data": NonNullable<Json>,"event_key": string,"id"?: string,"last_error"?: string | null,"lease"?: string | null,"lease_until"?: string | null,"locale": string,"next_attempt"?: string,"notification_id"?: string | null,"status"?: string,"updated_at"?: string,"workspace_id": string
                  }
                  Update: {
                    "attempts"?: number,"channel"?: string,"data"?: NonNullable<Json>,"event_key"?: string,"id"?: string,"last_error"?: string | null,"lease"?: string | null,"lease_until"?: string | null,"locale"?: string,"next_attempt"?: string,"notification_id"?: string | null,"status"?: string,"updated_at"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notification_deliveries_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notification_deliveries_workspace_id_notification_id_fkey"
      columns: ["workspace_id","notification_id"]
isOneToOne: false
      referencedRelation: "notifications"
      referencedColumns: ["workspace_id","id"]
    }
                  ]
                },"notification_delivery_attempts": {
                  Row: {
                    "attempt": number,"delivery_id": string,"error_class": string | null,"finished_at": string | null,"id": string,"lease": string,"outcome": string,"started_at": string,"updated_at": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attempt": number,"delivery_id": string,"error_class"?: string | null,"finished_at"?: string | null,"id"?: string,"lease": string,"outcome"?: string,"started_at"?: string,"updated_at"?: string,"workspace_id": string
                  }
                  Update: {
                    "attempt"?: number,"delivery_id"?: string,"error_class"?: string | null,"finished_at"?: string | null,"id"?: string,"lease"?: string,"outcome"?: string,"started_at"?: string,"updated_at"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notification_delivery_attempts_delivery_id_workspace_id_fkey"
      columns: ["delivery_id","workspace_id"]
isOneToOne: false
      referencedRelation: "notification_deliveries"
      referencedColumns: ["id","workspace_id"]
    },{
      foreignKeyName: "notification_delivery_attempts_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"notification_prefs": {
                  Row: {
                    "in_app": boolean,"kind": string,"locale": string,"telegram": boolean,"updated_at": string,"user_id": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "in_app"?: boolean,"kind": string,"locale"?: string,"telegram"?: boolean,"updated_at"?: string,"user_id": string,"workspace_id": string
                  }
                  Update: {
                    "in_app"?: boolean,"kind"?: string,"locale"?: string,"telegram"?: boolean,"updated_at"?: string,"user_id"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notification_prefs_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["user_id"]
    },{
      foreignKeyName: "notification_prefs_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"notifications": {
                  Row: {
                    "admin_only": boolean,"created_at": string,"data": NonNullable<Json>,"event_key": string,"id": string,"in_app": boolean,"locale": string,"read_at": string | null,"updated_at": string,"user_id": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "admin_only"?: boolean,"created_at"?: string,"data": NonNullable<Json>,"event_key": string,"id"?: string,"in_app": boolean,"locale": string,"read_at"?: string | null,"updated_at"?: string,"user_id": string,"workspace_id": string
                  }
                  Update: {
                    "admin_only"?: boolean,"created_at"?: string,"data"?: NonNullable<Json>,"event_key"?: string,"id"?: string,"in_app"?: boolean,"locale"?: string,"read_at"?: string | null,"updated_at"?: string,"user_id"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notifications_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["user_id"]
    },{
      foreignKeyName: "notifications_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"option_sets": {
                  Row: {
                    "allows_multi": boolean,"created_at": string,"id": string,"key": string,"label": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "allows_multi"?: boolean,"created_at"?: string,"id"?: string,"key": string,"label": string,"workspace_id": string
                  }
                  Update: {
                    "allows_multi"?: boolean,"created_at"?: string,"id"?: string,"key"?: string,"label"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "option_sets_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"options": {
                  Row: {
                    "archived_at": string | null,"color_token": string,"created_at": string,"created_by": string | null,"emoji": string | null,"icon": string | null,"id": string,"label": string,"set_id": string,"sort_order": number,"updated_at": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"color_token"?: string,"created_at"?: string,"created_by"?: string | null,"emoji"?: string | null,"icon"?: string | null,"id"?: string,"label": string,"set_id": string,"sort_order"?: number,"updated_at"?: string,"workspace_id": string
                  }
                  Update: {
                    "archived_at"?: string | null,"color_token"?: string,"created_at"?: string,"created_by"?: string | null,"emoji"?: string | null,"icon"?: string | null,"id"?: string,"label"?: string,"set_id"?: string,"sort_order"?: number,"updated_at"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "options_set_id_fkey"
      columns: ["set_id"]
isOneToOne: false
      referencedRelation: "option_sets"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "options_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"order_counters": {
                  Row: {
                    "next_seq": number,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "next_seq"?: number,"workspace_id": string
                  }
                  Update: {
                    "next_seq"?: number,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "order_counters_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: true
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"order_lines": {
                  Row: {
                    "created_at": string,"id": string,"order_id": string,"position": number,"product_id": string,"quantity": number,"selection_label": string,"unit_price": number,"updated_at": string,"variant_id": string | null,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"order_id": string,"position": number,"product_id": string,"quantity": number,"selection_label": string,"unit_price": number,"updated_at"?: string,"variant_id"?: string | null,"workspace_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"order_id"?: string,"position"?: number,"product_id"?: string,"quantity"?: number,"selection_label"?: string,"unit_price"?: number,"updated_at"?: string,"variant_id"?: string | null,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "order_lines_order_id_workspace_id_product_id_fkey"
      columns: ["order_id","workspace_id","product_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id","workspace_id","product_id"]
    },{
      foreignKeyName: "order_lines_product_id_workspace_id_fkey"
      columns: ["product_id","workspace_id"]
isOneToOne: false
      referencedRelation: "product_stats"
      referencedColumns: ["id","workspace_id"]
    },{
      foreignKeyName: "order_lines_product_id_workspace_id_fkey"
      columns: ["product_id","workspace_id"]
isOneToOne: false
      referencedRelation: "product_stock_stages"
      referencedColumns: ["product_id","workspace_id"]
    },{
      foreignKeyName: "order_lines_product_id_workspace_id_fkey"
      columns: ["product_id","workspace_id"]
isOneToOne: false
      referencedRelation: "product_stock_v"
      referencedColumns: ["product_id","workspace_id"]
    },{
      foreignKeyName: "order_lines_product_id_workspace_id_fkey"
      columns: ["product_id","workspace_id"]
isOneToOne: false
      referencedRelation: "product_variant_stock_v"
      referencedColumns: ["product_id","workspace_id"]
    },{
      foreignKeyName: "order_lines_product_id_workspace_id_fkey"
      columns: ["product_id","workspace_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id","workspace_id"]
    },{
      foreignKeyName: "order_lines_variant_id_product_id_fkey"
      columns: ["variant_id","product_id"]
isOneToOne: false
      referencedRelation: "product_variants"
      referencedColumns: ["id","product_id"]
    },{
      foreignKeyName: "order_lines_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"order_security_context": {
                  Row: {
                    "created_at": string,"ip": unknown,"order_id": string,"request_id": string,"store_id": string,"updated_at": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"ip": unknown,"order_id": string,"request_id": string,"store_id": string,"updated_at"?: string,"workspace_id": string
                  }
                  Update: {
                    "created_at"?: string,"ip"?: unknown,"order_id"?: string,"request_id"?: string,"store_id"?: string,"updated_at"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "order_security_context_order_id_store_id_workspace_id_fkey"
      columns: ["order_id","store_id","workspace_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id","store_id","workspace_id"]
    },{
      foreignKeyName: "order_security_context_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"order_status_history": {
                  Row: {
                    "actor": string | null,"comment": string | null,"created_at": string,"from_status": string | null,"id": number,"order_id": string,"stage": string,"to_status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "actor"?: string | null,"comment"?: string | null,"created_at"?: string,"from_status"?: string | null,"id"?: never,"order_id": string,"stage": string,"to_status": string
                  }
                  Update: {
                    "actor"?: string | null,"comment"?: string | null,"created_at"?: string,"from_status"?: string | null,"id"?: never,"order_id"?: string,"stage"?: string,"to_status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "order_status_history_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    }
                  ]
                },"order_tags": {
                  Row: {
                    "created_at": string,"option_id": string,"order_id": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"option_id": string,"order_id": string,"workspace_id": string
                  }
                  Update: {
                    "created_at"?: string,"option_id"?: string,"order_id"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "order_tags_option_id_fkey"
      columns: ["option_id"]
isOneToOne: false
      referencedRelation: "options"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_tags_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_tags_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"order_tracking": {
                  Row: {
                    "consent": boolean,"country_digest": string,"created_at": string,"dataset_id": string,"lifecycle": boolean,"order_id": string,"phone_digest": string,"public_event_key": string,"purchase_trigger": string,"source_url": string,"store_id": string,"updated_at": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "consent": boolean,"country_digest": string,"created_at"?: string,"dataset_id": string,"lifecycle"?: boolean,"order_id": string,"phone_digest": string,"public_event_key"?: string,"purchase_trigger": string,"source_url": string,"store_id": string,"updated_at"?: string,"workspace_id": string
                  }
                  Update: {
                    "consent"?: boolean,"country_digest"?: string,"created_at"?: string,"dataset_id"?: string,"lifecycle"?: boolean,"order_id"?: string,"phone_digest"?: string,"public_event_key"?: string,"purchase_trigger"?: string,"source_url"?: string,"store_id"?: string,"updated_at"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "order_tracking_order_id_store_id_workspace_id_fkey"
      columns: ["order_id","store_id","workspace_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id","store_id","workspace_id"]
    },{
      foreignKeyName: "order_tracking_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"order_views": {
                  Row: {
                    "config": NonNullable<Json>,"created_at": string,"emoji": string | null,"id": string,"layout": string,"name": string,"owner_id": string | null,"position": number,"scope": string,"seed_key": string | null,"updated_at": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "config"?: NonNullable<Json>,"created_at"?: string,"emoji"?: string | null,"id"?: string,"layout"?: string,"name": string,"owner_id"?: string | null,"position"?: number,"scope": string,"seed_key"?: string | null,"updated_at"?: string,"workspace_id": string
                  }
                  Update: {
                    "config"?: NonNullable<Json>,"created_at"?: string,"emoji"?: string | null,"id"?: string,"layout"?: string,"name"?: string,"owner_id"?: string | null,"position"?: number,"scope"?: string,"seed_key"?: string | null,"updated_at"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "order_views_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"orders": {
                  Row: {
                    "address": string | null,"assigned_confirmation_agent": string | null,"assigned_delivery_agent": string | null,"callback_at": string | null,"cancellation_reason_option_id": string | null,"commune": string | null,"confirmation_attempts": number,"confirmation_comment": string | null,"confirmation_status": Database["public"]['Enums']["confirmation_status"],"created_at": string,"created_by": string | null,"customer_id": string | null,"customer_name": string | null,"customer_phone": string | null,"delivery_fee": number | null,"delivery_fee_source": Database["public"]['Enums']["delivery_fee_source"],"delivery_status": Database["public"]['Enums']["delivery_status"],"delivery_type": Database["public"]['Enums']["delivery_type"],"duplicate_of": string | null,"exact_merchandise": number | null,"excluded_reason": string | null,"external_id": string | null,"id": string,"is_duplicate_suspect": boolean,"offer_snapshot": Json | null,"order_number": string | null,"order_seq": number,"placed_at": string | null,"product_id": string | null,"quantity": number,"sale_price": number | null,"source": Database["public"]['Enums']["order_source"],"store_id": string | null,"swapped_to_order_id": string | null,"updated_at": string,"variant": string | null,"variant_id": string | null,"webhook_event_id": string | null,"wilaya_code": number | null,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string | null,"assigned_confirmation_agent"?: string | null,"assigned_delivery_agent"?: string | null,"callback_at"?: string | null,"cancellation_reason_option_id"?: string | null,"commune"?: string | null,"confirmation_attempts"?: number,"confirmation_comment"?: string | null,"confirmation_status"?: Database["public"]['Enums']["confirmation_status"],"created_at"?: string,"created_by"?: string | null,"customer_id"?: string | null,"customer_name"?: string | null,"customer_phone"?: string | null,"delivery_fee"?: number | null,"delivery_fee_source"?: Database["public"]['Enums']["delivery_fee_source"],"delivery_status"?: Database["public"]['Enums']["delivery_status"],"delivery_type"?: Database["public"]['Enums']["delivery_type"],"duplicate_of"?: string | null,"exact_merchandise"?: number | null,"excluded_reason"?: string | null,"external_id"?: string | null,"id"?: string,"is_duplicate_suspect"?: boolean,"offer_snapshot"?: Json | null,"order_number"?: string | null,"order_seq"?: number,"placed_at"?: string | null,"product_id"?: string | null,"quantity"?: number,"sale_price"?: number | null,"source"?: Database["public"]['Enums']["order_source"],"store_id"?: string | null,"swapped_to_order_id"?: string | null,"updated_at"?: string,"variant"?: string | null,"variant_id"?: string | null,"webhook_event_id"?: string | null,"wilaya_code"?: number | null,"workspace_id": string
                  }
                  Update: {
                    "address"?: string | null,"assigned_confirmation_agent"?: string | null,"assigned_delivery_agent"?: string | null,"callback_at"?: string | null,"cancellation_reason_option_id"?: string | null,"commune"?: string | null,"confirmation_attempts"?: number,"confirmation_comment"?: string | null,"confirmation_status"?: Database["public"]['Enums']["confirmation_status"],"created_at"?: string,"created_by"?: string | null,"customer_id"?: string | null,"customer_name"?: string | null,"customer_phone"?: string | null,"delivery_fee"?: number | null,"delivery_fee_source"?: Database["public"]['Enums']["delivery_fee_source"],"delivery_status"?: Database["public"]['Enums']["delivery_status"],"delivery_type"?: Database["public"]['Enums']["delivery_type"],"duplicate_of"?: string | null,"exact_merchandise"?: number | null,"excluded_reason"?: string | null,"external_id"?: string | null,"id"?: string,"is_duplicate_suspect"?: boolean,"offer_snapshot"?: Json | null,"order_number"?: string | null,"order_seq"?: number,"placed_at"?: string | null,"product_id"?: string | null,"quantity"?: number,"sale_price"?: number | null,"source"?: Database["public"]['Enums']["order_source"],"store_id"?: string | null,"swapped_to_order_id"?: string | null,"updated_at"?: string,"variant"?: string | null,"variant_id"?: string | null,"webhook_event_id"?: string | null,"wilaya_code"?: number | null,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "orders_cancellation_reason_option_id_fkey"
      columns: ["cancellation_reason_option_id"]
isOneToOne: false
      referencedRelation: "options"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "orders_customer_id_fkey"
      columns: ["customer_id"]
isOneToOne: false
      referencedRelation: "customer_delivery_stats"
      referencedColumns: ["customer_id"]
    },{
      foreignKeyName: "orders_customer_id_fkey"
      columns: ["customer_id"]
isOneToOne: false
      referencedRelation: "customer_stats"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "orders_customer_id_fkey"
      columns: ["customer_id"]
isOneToOne: false
      referencedRelation: "customers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "orders_duplicate_of_fkey"
      columns: ["duplicate_of"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "orders_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "product_stats"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "orders_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "product_stock_stages"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "orders_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "product_stock_v"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "orders_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "product_variant_stock_v"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "orders_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "orders_store_scope_fk"
      columns: ["store_id","workspace_id"]
isOneToOne: false
      referencedRelation: "stores"
      referencedColumns: ["id","workspace_id"]
    },{
      foreignKeyName: "orders_swapped_to_order_id_fkey"
      columns: ["swapped_to_order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "orders_variant_fk"
      columns: ["variant_id","product_id"]
isOneToOne: false
      referencedRelation: "product_variants"
      referencedColumns: ["id","product_id"]
    },{
      foreignKeyName: "orders_webhook_event_id_fkey"
      columns: ["webhook_event_id"]
isOneToOne: false
      referencedRelation: "webhook_events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "orders_wilaya_code_fkey"
      columns: ["wilaya_code"]
isOneToOne: false
      referencedRelation: "wilayas"
      referencedColumns: ["code"]
    },{
      foreignKeyName: "orders_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"product_costs": {
                  Row: {
                    "fx_rate": number,"product_id": string,"sourcing_cost": number,"sourcing_cost_dzd": number | null,"sourcing_currency": Database["public"]['Enums']["currency_code"],"updated_at": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "fx_rate"?: number,"product_id": string,"sourcing_cost"?: number,"sourcing_cost_dzd"?: never,"sourcing_currency"?: Database["public"]['Enums']["currency_code"],"updated_at"?: string,"workspace_id": string
                  }
                  Update: {
                    "fx_rate"?: number,"product_id"?: string,"sourcing_cost"?: number,"sourcing_cost_dzd"?: never,"sourcing_currency"?: Database["public"]['Enums']["currency_code"],"updated_at"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "product_costs_product_id_fkey"
      columns: ["product_id"]
isOneToOne: true
      referencedRelation: "product_stats"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "product_costs_product_id_fkey"
      columns: ["product_id"]
isOneToOne: true
      referencedRelation: "product_stock_stages"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "product_costs_product_id_fkey"
      columns: ["product_id"]
isOneToOne: true
      referencedRelation: "product_stock_v"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "product_costs_product_id_fkey"
      columns: ["product_id"]
isOneToOne: true
      referencedRelation: "product_variant_stock_v"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "product_costs_product_id_fkey"
      columns: ["product_id"]
isOneToOne: true
      referencedRelation: "products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "product_costs_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"product_forms": {
                  Row: {
                    "delivery_methods": (string)[],"fields": NonNullable<Json>,"product_id": string,"updated_at": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "delivery_methods"?: (string)[],"fields"?: NonNullable<Json>,"product_id": string,"updated_at"?: string,"workspace_id": string
                  }
                  Update: {
                    "delivery_methods"?: (string)[],"fields"?: NonNullable<Json>,"product_id"?: string,"updated_at"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "product_forms_product_id_workspace_id_fkey"
      columns: ["product_id","workspace_id"]
isOneToOne: false
      referencedRelation: "product_stats"
      referencedColumns: ["id","workspace_id"]
    },{
      foreignKeyName: "product_forms_product_id_workspace_id_fkey"
      columns: ["product_id","workspace_id"]
isOneToOne: false
      referencedRelation: "product_stock_stages"
      referencedColumns: ["product_id","workspace_id"]
    },{
      foreignKeyName: "product_forms_product_id_workspace_id_fkey"
      columns: ["product_id","workspace_id"]
isOneToOne: false
      referencedRelation: "product_stock_v"
      referencedColumns: ["product_id","workspace_id"]
    },{
      foreignKeyName: "product_forms_product_id_workspace_id_fkey"
      columns: ["product_id","workspace_id"]
isOneToOne: false
      referencedRelation: "product_variant_stock_v"
      referencedColumns: ["product_id","workspace_id"]
    },{
      foreignKeyName: "product_forms_product_id_workspace_id_fkey"
      columns: ["product_id","workspace_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id","workspace_id"]
    },{
      foreignKeyName: "product_forms_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"product_offers": {
                  Row: {
                    "active_from": string | null,"active_to": string | null,"bump_price": number | null,"bump_product_id": string | null,"created_at": string,"id": string,"is_active": boolean,"is_default": boolean,"kind": string,"label": string,"position": number,"product_id": string,"qty": number | null,"total_price": number | null,"updated_at": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active_from"?: string | null,"active_to"?: string | null,"bump_price"?: number | null,"bump_product_id"?: string | null,"created_at"?: string,"id"?: string,"is_active"?: boolean,"is_default"?: boolean,"kind": string,"label": string,"position"?: number,"product_id": string,"qty"?: number | null,"total_price"?: number | null,"updated_at"?: string,"workspace_id": string
                  }
                  Update: {
                    "active_from"?: string | null,"active_to"?: string | null,"bump_price"?: number | null,"bump_product_id"?: string | null,"created_at"?: string,"id"?: string,"is_active"?: boolean,"is_default"?: boolean,"kind"?: string,"label"?: string,"position"?: number,"product_id"?: string,"qty"?: number | null,"total_price"?: number | null,"updated_at"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "product_offers_bump_product_id_workspace_id_fkey"
      columns: ["bump_product_id","workspace_id"]
isOneToOne: false
      referencedRelation: "product_stats"
      referencedColumns: ["id","workspace_id"]
    },{
      foreignKeyName: "product_offers_bump_product_id_workspace_id_fkey"
      columns: ["bump_product_id","workspace_id"]
isOneToOne: false
      referencedRelation: "product_stock_stages"
      referencedColumns: ["product_id","workspace_id"]
    },{
      foreignKeyName: "product_offers_bump_product_id_workspace_id_fkey"
      columns: ["bump_product_id","workspace_id"]
isOneToOne: false
      referencedRelation: "product_stock_v"
      referencedColumns: ["product_id","workspace_id"]
    },{
      foreignKeyName: "product_offers_bump_product_id_workspace_id_fkey"
      columns: ["bump_product_id","workspace_id"]
isOneToOne: false
      referencedRelation: "product_variant_stock_v"
      referencedColumns: ["product_id","workspace_id"]
    },{
      foreignKeyName: "product_offers_bump_product_id_workspace_id_fkey"
      columns: ["bump_product_id","workspace_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id","workspace_id"]
    },{
      foreignKeyName: "product_offers_product_id_workspace_id_fkey"
      columns: ["product_id","workspace_id"]
isOneToOne: false
      referencedRelation: "product_stats"
      referencedColumns: ["id","workspace_id"]
    },{
      foreignKeyName: "product_offers_product_id_workspace_id_fkey"
      columns: ["product_id","workspace_id"]
isOneToOne: false
      referencedRelation: "product_stock_stages"
      referencedColumns: ["product_id","workspace_id"]
    },{
      foreignKeyName: "product_offers_product_id_workspace_id_fkey"
      columns: ["product_id","workspace_id"]
isOneToOne: false
      referencedRelation: "product_stock_v"
      referencedColumns: ["product_id","workspace_id"]
    },{
      foreignKeyName: "product_offers_product_id_workspace_id_fkey"
      columns: ["product_id","workspace_id"]
isOneToOne: false
      referencedRelation: "product_variant_stock_v"
      referencedColumns: ["product_id","workspace_id"]
    },{
      foreignKeyName: "product_offers_product_id_workspace_id_fkey"
      columns: ["product_id","workspace_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id","workspace_id"]
    },{
      foreignKeyName: "product_offers_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"product_option_values": {
                  Row: {
                    "created_at": string,"id": string,"label": string,"option_id": string,"position": number,"price_delta": number,"product_id": string,"swatch_color": string | null,"swatch_image": string | null,"updated_at": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"label": string,"option_id": string,"position"?: number,"price_delta"?: number,"product_id": string,"swatch_color"?: string | null,"swatch_image"?: string | null,"updated_at"?: string,"workspace_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"label"?: string,"option_id"?: string,"position"?: number,"price_delta"?: number,"product_id"?: string,"swatch_color"?: string | null,"swatch_image"?: string | null,"updated_at"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "product_option_values_option_id_product_id_fkey"
      columns: ["option_id","product_id"]
isOneToOne: false
      referencedRelation: "product_options"
      referencedColumns: ["id","product_id"]
    },{
      foreignKeyName: "product_option_values_product_id_workspace_id_fkey"
      columns: ["product_id","workspace_id"]
isOneToOne: false
      referencedRelation: "product_stats"
      referencedColumns: ["id","workspace_id"]
    },{
      foreignKeyName: "product_option_values_product_id_workspace_id_fkey"
      columns: ["product_id","workspace_id"]
isOneToOne: false
      referencedRelation: "product_stock_stages"
      referencedColumns: ["product_id","workspace_id"]
    },{
      foreignKeyName: "product_option_values_product_id_workspace_id_fkey"
      columns: ["product_id","workspace_id"]
isOneToOne: false
      referencedRelation: "product_stock_v"
      referencedColumns: ["product_id","workspace_id"]
    },{
      foreignKeyName: "product_option_values_product_id_workspace_id_fkey"
      columns: ["product_id","workspace_id"]
isOneToOne: false
      referencedRelation: "product_variant_stock_v"
      referencedColumns: ["product_id","workspace_id"]
    },{
      foreignKeyName: "product_option_values_product_id_workspace_id_fkey"
      columns: ["product_id","workspace_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id","workspace_id"]
    },{
      foreignKeyName: "product_option_values_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"product_options": {
                  Row: {
                    "created_at": string,"id": string,"kind": string,"name": string,"position": number,"product_id": string,"updated_at": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"kind"?: string,"name": string,"position"?: number,"product_id": string,"updated_at"?: string,"workspace_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"kind"?: string,"name"?: string,"position"?: number,"product_id"?: string,"updated_at"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "product_options_product_id_workspace_id_fkey"
      columns: ["product_id","workspace_id"]
isOneToOne: false
      referencedRelation: "product_stats"
      referencedColumns: ["id","workspace_id"]
    },{
      foreignKeyName: "product_options_product_id_workspace_id_fkey"
      columns: ["product_id","workspace_id"]
isOneToOne: false
      referencedRelation: "product_stock_stages"
      referencedColumns: ["product_id","workspace_id"]
    },{
      foreignKeyName: "product_options_product_id_workspace_id_fkey"
      columns: ["product_id","workspace_id"]
isOneToOne: false
      referencedRelation: "product_stock_v"
      referencedColumns: ["product_id","workspace_id"]
    },{
      foreignKeyName: "product_options_product_id_workspace_id_fkey"
      columns: ["product_id","workspace_id"]
isOneToOne: false
      referencedRelation: "product_variant_stock_v"
      referencedColumns: ["product_id","workspace_id"]
    },{
      foreignKeyName: "product_options_product_id_workspace_id_fkey"
      columns: ["product_id","workspace_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id","workspace_id"]
    },{
      foreignKeyName: "product_options_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"product_pricing": {
                  Row: {
                    "ad_best_usd": number | null,"ad_medium_usd": number | null,"ad_worst_usd": number | null,"final_price": number | null,"overrides": NonNullable<Json>,"product_id": string,"updated_at": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "ad_best_usd"?: number | null,"ad_medium_usd"?: number | null,"ad_worst_usd"?: number | null,"final_price"?: number | null,"overrides"?: NonNullable<Json>,"product_id": string,"updated_at"?: string,"workspace_id": string
                  }
                  Update: {
                    "ad_best_usd"?: number | null,"ad_medium_usd"?: number | null,"ad_worst_usd"?: number | null,"final_price"?: number | null,"overrides"?: NonNullable<Json>,"product_id"?: string,"updated_at"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "product_pricing_product_id_workspace_id_fkey"
      columns: ["product_id","workspace_id"]
isOneToOne: false
      referencedRelation: "product_stats"
      referencedColumns: ["id","workspace_id"]
    },{
      foreignKeyName: "product_pricing_product_id_workspace_id_fkey"
      columns: ["product_id","workspace_id"]
isOneToOne: false
      referencedRelation: "product_stock_stages"
      referencedColumns: ["product_id","workspace_id"]
    },{
      foreignKeyName: "product_pricing_product_id_workspace_id_fkey"
      columns: ["product_id","workspace_id"]
isOneToOne: false
      referencedRelation: "product_stock_v"
      referencedColumns: ["product_id","workspace_id"]
    },{
      foreignKeyName: "product_pricing_product_id_workspace_id_fkey"
      columns: ["product_id","workspace_id"]
isOneToOne: false
      referencedRelation: "product_variant_stock_v"
      referencedColumns: ["product_id","workspace_id"]
    },{
      foreignKeyName: "product_pricing_product_id_workspace_id_fkey"
      columns: ["product_id","workspace_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id","workspace_id"]
    },{
      foreignKeyName: "product_pricing_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"product_scenarios": {
                  Row: {
                    "created_at": string,"id": string,"inputs": NonNullable<Json>,"product_id": string | null,"slug": string,"updated_at": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"inputs"?: NonNullable<Json>,"product_id"?: string | null,"slug": string,"updated_at"?: string,"workspace_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"inputs"?: NonNullable<Json>,"product_id"?: string | null,"slug"?: string,"updated_at"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "product_scenarios_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "product_stats"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "product_scenarios_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "product_stock_stages"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "product_scenarios_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "product_stock_v"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "product_scenarios_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "product_variant_stock_v"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "product_scenarios_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "product_scenarios_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"product_variant_values": {
                  Row: {
                    "option_id": string,"product_id": string,"value_id": string,"variant_id": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "option_id": string,"product_id": string,"value_id": string,"variant_id": string,"workspace_id": string
                  }
                  Update: {
                    "option_id"?: string,"product_id"?: string,"value_id"?: string,"variant_id"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "product_variant_values_product_id_workspace_id_fkey"
      columns: ["product_id","workspace_id"]
isOneToOne: false
      referencedRelation: "product_stats"
      referencedColumns: ["id","workspace_id"]
    },{
      foreignKeyName: "product_variant_values_product_id_workspace_id_fkey"
      columns: ["product_id","workspace_id"]
isOneToOne: false
      referencedRelation: "product_stock_stages"
      referencedColumns: ["product_id","workspace_id"]
    },{
      foreignKeyName: "product_variant_values_product_id_workspace_id_fkey"
      columns: ["product_id","workspace_id"]
isOneToOne: false
      referencedRelation: "product_stock_v"
      referencedColumns: ["product_id","workspace_id"]
    },{
      foreignKeyName: "product_variant_values_product_id_workspace_id_fkey"
      columns: ["product_id","workspace_id"]
isOneToOne: false
      referencedRelation: "product_variant_stock_v"
      referencedColumns: ["product_id","workspace_id"]
    },{
      foreignKeyName: "product_variant_values_product_id_workspace_id_fkey"
      columns: ["product_id","workspace_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id","workspace_id"]
    },{
      foreignKeyName: "product_variant_values_value_id_product_id_option_id_fkey"
      columns: ["value_id","product_id","option_id"]
isOneToOne: false
      referencedRelation: "product_option_values"
      referencedColumns: ["id","product_id","option_id"]
    },{
      foreignKeyName: "product_variant_values_variant_id_product_id_fkey"
      columns: ["variant_id","product_id"]
isOneToOne: false
      referencedRelation: "product_variants"
      referencedColumns: ["id","product_id"]
    },{
      foreignKeyName: "product_variant_values_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"product_variants": {
                  Row: {
                    "compare_at_override": number | null,"created_at": string,"id": string,"is_active": boolean,"price_override": number | null,"product_id": string,"sku": string | null,"stock": number,"updated_at": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "compare_at_override"?: number | null,"created_at"?: string,"id"?: string,"is_active"?: boolean,"price_override"?: number | null,"product_id": string,"sku"?: string | null,"stock"?: number,"updated_at"?: string,"workspace_id": string
                  }
                  Update: {
                    "compare_at_override"?: number | null,"created_at"?: string,"id"?: string,"is_active"?: boolean,"price_override"?: number | null,"product_id"?: string,"sku"?: string | null,"stock"?: number,"updated_at"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "product_variants_product_id_workspace_id_fkey"
      columns: ["product_id","workspace_id"]
isOneToOne: false
      referencedRelation: "product_stats"
      referencedColumns: ["id","workspace_id"]
    },{
      foreignKeyName: "product_variants_product_id_workspace_id_fkey"
      columns: ["product_id","workspace_id"]
isOneToOne: false
      referencedRelation: "product_stock_stages"
      referencedColumns: ["product_id","workspace_id"]
    },{
      foreignKeyName: "product_variants_product_id_workspace_id_fkey"
      columns: ["product_id","workspace_id"]
isOneToOne: false
      referencedRelation: "product_stock_v"
      referencedColumns: ["product_id","workspace_id"]
    },{
      foreignKeyName: "product_variants_product_id_workspace_id_fkey"
      columns: ["product_id","workspace_id"]
isOneToOne: false
      referencedRelation: "product_variant_stock_v"
      referencedColumns: ["product_id","workspace_id"]
    },{
      foreignKeyName: "product_variants_product_id_workspace_id_fkey"
      columns: ["product_id","workspace_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id","workspace_id"]
    },{
      foreignKeyName: "product_variants_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"products": {
                  Row: {
                    "category_option_id": string | null,"compare_at_price": number | null,"created_at": string,"created_by": string | null,"fabric_option_id": string | null,"id": string,"images": (string)[],"is_active": boolean,"low_stock_threshold": number,"name": string,"notes": string | null,"pricing_mode": string,"sale_price": number | null,"sku": string | null,"status": Database["public"]['Enums']["product_status"],"stock": number,"updated_at": string,"variants": NonNullable<Json>,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "category_option_id"?: string | null,"compare_at_price"?: number | null,"created_at"?: string,"created_by"?: string | null,"fabric_option_id"?: string | null,"id"?: string,"images"?: (string)[],"is_active"?: boolean,"low_stock_threshold"?: number,"name": string,"notes"?: string | null,"pricing_mode"?: string,"sale_price"?: number | null,"sku"?: string | null,"status"?: Database["public"]['Enums']["product_status"],"stock"?: number,"updated_at"?: string,"variants"?: NonNullable<Json>,"workspace_id": string
                  }
                  Update: {
                    "category_option_id"?: string | null,"compare_at_price"?: number | null,"created_at"?: string,"created_by"?: string | null,"fabric_option_id"?: string | null,"id"?: string,"images"?: (string)[],"is_active"?: boolean,"low_stock_threshold"?: number,"name"?: string,"notes"?: string | null,"pricing_mode"?: string,"sale_price"?: number | null,"sku"?: string | null,"status"?: Database["public"]['Enums']["product_status"],"stock"?: number,"updated_at"?: string,"variants"?: NonNullable<Json>,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "products_category_option_id_fkey"
      columns: ["category_option_id"]
isOneToOne: false
      referencedRelation: "options"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "products_fabric_option_id_fkey"
      columns: ["fabric_option_id"]
isOneToOne: false
      referencedRelation: "options"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "products_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "created_at": string,"display_name": string | null,"duty": string | null,"is_active": boolean,"role": Database["public"]['Enums']["app_role"],"updated_at": string,"user_id": string,"workspace_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"display_name"?: string | null,"duty"?: string | null,"is_active"?: boolean,"role"?: Database["public"]['Enums']["app_role"],"updated_at"?: string,"user_id": string,"workspace_id"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"display_name"?: string | null,"duty"?: string | null,"is_active"?: boolean,"role"?: Database["public"]['Enums']["app_role"],"updated_at"?: string,"user_id"?: string,"workspace_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "profiles_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"reviews": {
                  Row: {
                    "approved": boolean,"body": string,"created_at": string,"id": string,"name": string,"order_id": string | null,"product_id": string,"rating": number,"updated_at": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "approved"?: boolean,"body": string,"created_at"?: string,"id"?: string,"name": string,"order_id"?: string | null,"product_id": string,"rating": number,"updated_at"?: string,"workspace_id": string
                  }
                  Update: {
                    "approved"?: boolean,"body"?: string,"created_at"?: string,"id"?: string,"name"?: string,"order_id"?: string | null,"product_id"?: string,"rating"?: number,"updated_at"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "reviews_order_id_workspace_id_fkey"
      columns: ["order_id","workspace_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id","workspace_id"]
    },{
      foreignKeyName: "reviews_product_id_workspace_id_fkey"
      columns: ["product_id","workspace_id"]
isOneToOne: false
      referencedRelation: "product_stats"
      referencedColumns: ["id","workspace_id"]
    },{
      foreignKeyName: "reviews_product_id_workspace_id_fkey"
      columns: ["product_id","workspace_id"]
isOneToOne: false
      referencedRelation: "product_stock_stages"
      referencedColumns: ["product_id","workspace_id"]
    },{
      foreignKeyName: "reviews_product_id_workspace_id_fkey"
      columns: ["product_id","workspace_id"]
isOneToOne: false
      referencedRelation: "product_stock_v"
      referencedColumns: ["product_id","workspace_id"]
    },{
      foreignKeyName: "reviews_product_id_workspace_id_fkey"
      columns: ["product_id","workspace_id"]
isOneToOne: false
      referencedRelation: "product_variant_stock_v"
      referencedColumns: ["product_id","workspace_id"]
    },{
      foreignKeyName: "reviews_product_id_workspace_id_fkey"
      columns: ["product_id","workspace_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id","workspace_id"]
    },{
      foreignKeyName: "reviews_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"rules_docs": {
                  Row: {
                    "category": string | null,"content": string,"created_at": string,"id": string,"position": number,"title": string,"updated_at": string,"updated_by": string | null,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "category"?: string | null,"content"?: string,"created_at"?: string,"id"?: string,"position"?: number,"title": string,"updated_at"?: string,"updated_by"?: string | null,"workspace_id": string
                  }
                  Update: {
                    "category"?: string | null,"content"?: string,"created_at"?: string,"id"?: string,"position"?: number,"title"?: string,"updated_at"?: string,"updated_by"?: string | null,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "rules_docs_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"season_periods": {
                  Row: {
                    "created_at": string,"date_from": string,"date_to": string,"id": string,"season_id": string,"updated_at": string,"workspace_id": string,"year": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"date_from": string,"date_to": string,"id"?: string,"season_id": string,"updated_at"?: string,"workspace_id": string,"year": number
                  }
                  Update: {
                    "created_at"?: string,"date_from"?: string,"date_to"?: string,"id"?: string,"season_id"?: string,"updated_at"?: string,"workspace_id"?: string,"year"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "season_periods_season_id_workspace_id_fkey"
      columns: ["season_id","workspace_id"]
isOneToOne: false
      referencedRelation: "seasons"
      referencedColumns: ["id","workspace_id"]
    },{
      foreignKeyName: "season_periods_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"seasons": {
                  Row: {
                    "created_at": string,"id": string,"name": string,"name_key": string | null,"sort": number,"updated_at": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"name": string,"name_key"?: string | null,"sort"?: number,"updated_at"?: string,"workspace_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"name"?: string,"name_key"?: string | null,"sort"?: number,"updated_at"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "seasons_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"settings": {
                  Row: {
                    "key": string,"updated_at": string,"value": NonNullable<Json>,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "key": string,"updated_at"?: string,"value": NonNullable<Json>,"workspace_id": string
                  }
                  Update: {
                    "key"?: string,"updated_at"?: string,"value"?: NonNullable<Json>,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "settings_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"shipment_dispatch_claims": {
                  Row: {
                    "carrier": string,"courier_key": string,"created_at": string,"observed_at": string | null,"observed_courier_key": string | null,"observed_parcel_id": string | null,"observed_tracking_number": string | null,"operation_id": string,"order_id": string,"reference": string,"shipment_id": string | null,"state": string,"store_id": string | null,"updated_at": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "carrier": string,"courier_key"?: string,"created_at"?: string,"observed_at"?: string | null,"observed_courier_key"?: string | null,"observed_parcel_id"?: string | null,"observed_tracking_number"?: string | null,"operation_id"?: string,"order_id": string,"reference": string,"shipment_id"?: string | null,"state"?: string,"store_id"?: string | null,"updated_at"?: string,"workspace_id": string
                  }
                  Update: {
                    "carrier"?: string,"courier_key"?: string,"created_at"?: string,"observed_at"?: string | null,"observed_courier_key"?: string | null,"observed_parcel_id"?: string | null,"observed_tracking_number"?: string | null,"operation_id"?: string,"order_id"?: string,"reference"?: string,"shipment_id"?: string | null,"state"?: string,"store_id"?: string | null,"updated_at"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "claims_store_scope_fk"
      columns: ["store_id","workspace_id"]
isOneToOne: false
      referencedRelation: "stores"
      referencedColumns: ["id","workspace_id"]
    },{
      foreignKeyName: "shipment_claim_order_scope_fk"
      columns: ["order_id","workspace_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id","workspace_id"]
    },{
      foreignKeyName: "shipment_claim_shipment_scope_fk"
      columns: ["shipment_id","workspace_id"]
isOneToOne: false
      referencedRelation: "shipments"
      referencedColumns: ["id","workspace_id"]
    },{
      foreignKeyName: "shipment_dispatch_claims_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"shipment_dispatch_transitions": {
                  Row: {
                    "actor_id": string | null,"carrier": string,"courier_key": string,"created_at": string,"from_state": string | null,"id": string,"operation_id": string,"order_id": string,"to_state": string,"updated_at": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "actor_id"?: string | null,"carrier": string,"courier_key": string,"created_at"?: string,"from_state"?: string | null,"id"?: string,"operation_id": string,"order_id": string,"to_state": string,"updated_at"?: string,"workspace_id": string
                  }
                  Update: {
                    "actor_id"?: string | null,"carrier"?: string,"courier_key"?: string,"created_at"?: string,"from_state"?: string | null,"id"?: string,"operation_id"?: string,"order_id"?: string,"to_state"?: string,"updated_at"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "shipment_dispatch_transitions_operation_id_fkey"
      columns: ["operation_id"]
isOneToOne: false
      referencedRelation: "shipment_dispatch_claims"
      referencedColumns: ["operation_id"]
    },{
      foreignKeyName: "shipment_dispatch_transitions_order_id_workspace_id_fkey"
      columns: ["order_id","workspace_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id","workspace_id"]
    },{
      foreignKeyName: "shipment_dispatch_transitions_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"shipment_events": {
                  Row: {
                    "id": string,"occurred_at": string,"provider_event_id": string | null,"received_at": string,"shipment_id": string,"state": string,"updated_at": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"occurred_at": string,"provider_event_id"?: string | null,"received_at"?: string,"shipment_id": string,"state": string,"updated_at"?: string,"workspace_id": string
                  }
                  Update: {
                    "id"?: string,"occurred_at"?: string,"provider_event_id"?: string | null,"received_at"?: string,"shipment_id"?: string,"state"?: string,"updated_at"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "shipment_events_scope_fk"
      columns: ["shipment_id","workspace_id"]
isOneToOne: false
      referencedRelation: "shipments"
      referencedColumns: ["id","workspace_id"]
    },{
      foreignKeyName: "shipment_events_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"shipment_reconciliation_reviews": {
                  Row: {
                    "created_at": string,"id": string,"order_id": string,"reason": string,"requested_by": string,"updated_at": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"order_id": string,"reason": string,"requested_by": string,"updated_at"?: string,"workspace_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"order_id"?: string,"reason"?: string,"requested_by"?: string,"updated_at"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "shipment_reconciliation_reviews_order_id_workspace_id_fkey"
      columns: ["order_id","workspace_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id","workspace_id"]
    },{
      foreignKeyName: "shipment_reconciliation_reviews_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"shipments": {
                  Row: {
                    "carrier": string,"courier_key": string,"created_at": string,"id": string,"occurred_at": string | null,"order_id": string,"parcel_id": string,"situation": string | null,"state": string | null,"state_slug": string | null,"store_id": string | null,"tracking_number": string | null,"updated_at": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "carrier": string,"courier_key"?: string,"created_at"?: string,"id"?: string,"occurred_at"?: string | null,"order_id": string,"parcel_id": string,"situation"?: string | null,"state"?: string | null,"state_slug"?: string | null,"store_id"?: string | null,"tracking_number"?: string | null,"updated_at"?: string,"workspace_id": string
                  }
                  Update: {
                    "carrier"?: string,"courier_key"?: string,"created_at"?: string,"id"?: string,"occurred_at"?: string | null,"order_id"?: string,"parcel_id"?: string,"situation"?: string | null,"state"?: string | null,"state_slug"?: string | null,"store_id"?: string | null,"tracking_number"?: string | null,"updated_at"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "shipments_order_scope_fk"
      columns: ["order_id","workspace_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id","workspace_id"]
    },{
      foreignKeyName: "shipments_store_scope_fk"
      columns: ["store_id","workspace_id"]
isOneToOne: false
      referencedRelation: "stores"
      referencedColumns: ["id","workspace_id"]
    },{
      foreignKeyName: "shipments_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"size_sets": {
                  Row: {
                    "created_at": string,"id": string,"items": (string)[],"name": string,"position": number,"updated_at": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"items": (string)[],"name": string,"position"?: number,"updated_at"?: string,"workspace_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"items"?: (string)[],"name"?: string,"position"?: number,"updated_at"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "size_sets_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"status_label_overrides": {
                  Row: {
                    "id": string,"kind": string,"label_ar": string | null,"label_en": string | null,"status_key": string,"updated_at": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"kind": string,"label_ar"?: string | null,"label_en"?: string | null,"status_key": string,"updated_at"?: string,"workspace_id": string
                  }
                  Update: {
                    "id"?: string,"kind"?: string,"label_ar"?: string | null,"label_en"?: string | null,"status_key"?: string,"updated_at"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "status_label_overrides_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"stock_movements": {
                  Row: {
                    "count_id": string | null,"created_at": string,"created_by": string | null,"delta": number,"id": string,"note": string | null,"order_id": string | null,"product_id": string,"reason": Database["public"]['Enums']["stock_reason"],"variant_id": string | null,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "count_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"delta": number,"id"?: string,"note"?: string | null,"order_id"?: string | null,"product_id": string,"reason": Database["public"]['Enums']["stock_reason"],"variant_id"?: string | null,"workspace_id": string
                  }
                  Update: {
                    "count_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"delta"?: number,"id"?: string,"note"?: string | null,"order_id"?: string | null,"product_id"?: string,"reason"?: Database["public"]['Enums']["stock_reason"],"variant_id"?: string | null,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "stock_movements_order_fk"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_movements_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "product_stats"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_movements_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "product_stock_stages"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "stock_movements_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "product_stock_v"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "stock_movements_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "product_variant_stock_v"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "stock_movements_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_movements_variant_fk"
      columns: ["variant_id","product_id"]
isOneToOne: false
      referencedRelation: "product_variants"
      referencedColumns: ["id","product_id"]
    },{
      foreignKeyName: "stock_movements_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"store_analytics_configs": {
                  Row: {
                    "clarity_project_id": string | null,"store_id": string,"updated_at": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "clarity_project_id"?: string | null,"store_id": string,"updated_at"?: string,"workspace_id": string
                  }
                  Update: {
                    "clarity_project_id"?: string | null,"store_id"?: string,"updated_at"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "store_analytics_configs_store_id_workspace_id_fkey"
      columns: ["store_id","workspace_id"]
isOneToOne: false
      referencedRelation: "stores"
      referencedColumns: ["id","workspace_id"]
    },{
      foreignKeyName: "store_analytics_configs_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"store_checkout_limits": {
                  Row: {
                    "attempts": number,"expires_at": string,"identity_digest": string,"store_id": string,"updated_at": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts": number,"expires_at": string,"identity_digest": string,"store_id": string,"updated_at"?: string,"workspace_id": string
                  }
                  Update: {
                    "attempts"?: number,"expires_at"?: string,"identity_digest"?: string,"store_id"?: string,"updated_at"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "store_checkout_limits_store_id_workspace_id_fkey"
      columns: ["store_id","workspace_id"]
isOneToOne: false
      referencedRelation: "stores"
      referencedColumns: ["id","workspace_id"]
    },{
      foreignKeyName: "store_checkout_limits_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"store_checkout_receipts": {
                  Row: {
                    "created_at": string,"delivery_fee": number,"expires_at": string,"merchandise": number,"order_id": string,"receipt_id": string,"request_digest": string,"request_id": string,"selection": NonNullable<Json>,"store_id": string,"updated_at": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"delivery_fee": number,"expires_at"?: string,"merchandise": number,"order_id": string,"receipt_id"?: string,"request_digest": string,"request_id": string,"selection": NonNullable<Json>,"store_id": string,"updated_at"?: string,"workspace_id": string
                  }
                  Update: {
                    "created_at"?: string,"delivery_fee"?: number,"expires_at"?: string,"merchandise"?: number,"order_id"?: string,"receipt_id"?: string,"request_digest"?: string,"request_id"?: string,"selection"?: NonNullable<Json>,"store_id"?: string,"updated_at"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "receipt_parent_scope"
      columns: ["order_id","store_id","workspace_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id","store_id","workspace_id"]
    },{
      foreignKeyName: "store_checkout_receipts_order_id_fkey"
      columns: ["order_id"]
isOneToOne: true
      referencedRelation: "orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "store_checkout_receipts_store_id_workspace_id_fkey"
      columns: ["store_id","workspace_id"]
isOneToOne: false
      referencedRelation: "stores"
      referencedColumns: ["id","workspace_id"]
    },{
      foreignKeyName: "store_checkout_receipts_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"store_courier_credentials": {
                  Row: {
                    "ciphertext": string,"courier_key": string,"created_at": string,"id": string,"key_version": string,"store_id": string,"updated_at": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "ciphertext": string,"courier_key": string,"created_at"?: string,"id"?: string,"key_version": string,"store_id": string,"updated_at"?: string,"workspace_id": string
                  }
                  Update: {
                    "ciphertext"?: string,"courier_key"?: string,"created_at"?: string,"id"?: string,"key_version"?: string,"store_id"?: string,"updated_at"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "store_courier_credentials_store_id_workspace_id_fkey"
      columns: ["store_id","workspace_id"]
isOneToOne: false
      referencedRelation: "stores"
      referencedColumns: ["id","workspace_id"]
    },{
      foreignKeyName: "store_courier_credentials_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"store_domains": {
                  Row: {
                    "active": boolean,"challenge": string,"hostname": string,"id": string,"requested_at": string,"store_id": string,"tls_evidence": string | null,"tls_expires_at": string | null,"tls_provider": string | null,"tls_ready_at": string | null,"tls_status": string,"updated_at": string,"verified_at": string | null,"verified_expires_at": string | null,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"challenge"?: string,"hostname": string,"id"?: string,"requested_at"?: string,"store_id": string,"tls_evidence"?: string | null,"tls_expires_at"?: string | null,"tls_provider"?: string | null,"tls_ready_at"?: string | null,"tls_status"?: string,"updated_at"?: string,"verified_at"?: string | null,"verified_expires_at"?: string | null,"workspace_id": string
                  }
                  Update: {
                    "active"?: boolean,"challenge"?: string,"hostname"?: string,"id"?: string,"requested_at"?: string,"store_id"?: string,"tls_evidence"?: string | null,"tls_expires_at"?: string | null,"tls_provider"?: string | null,"tls_ready_at"?: string | null,"tls_status"?: string,"updated_at"?: string,"verified_at"?: string | null,"verified_expires_at"?: string | null,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "store_domains_store_id_workspace_id_fkey"
      columns: ["store_id","workspace_id"]
isOneToOne: false
      referencedRelation: "stores"
      referencedColumns: ["id","workspace_id"]
    },{
      foreignKeyName: "store_domains_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"store_ip_blocks": {
                  Row: {
                    "blocked_at": string,"blocked_by": string | null,"created_at": string,"expires_at": string | null,"id": string,"ip": unknown,"reason": string,"released_at": string | null,"reset_at": string | null,"source": string,"stopped_attempts": number,"store_id": string,"updated_at": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "blocked_at"?: string,"blocked_by"?: string | null,"created_at"?: string,"expires_at"?: string | null,"id"?: string,"ip": unknown,"reason": string,"released_at"?: string | null,"reset_at"?: string | null,"source": string,"stopped_attempts"?: number,"store_id": string,"updated_at"?: string,"workspace_id": string
                  }
                  Update: {
                    "blocked_at"?: string,"blocked_by"?: string | null,"created_at"?: string,"expires_at"?: string | null,"id"?: string,"ip"?: unknown,"reason"?: string,"released_at"?: string | null,"reset_at"?: string | null,"source"?: string,"stopped_attempts"?: number,"store_id"?: string,"updated_at"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "store_ip_blocks_store_id_workspace_id_fkey"
      columns: ["store_id","workspace_id"]
isOneToOne: false
      referencedRelation: "stores"
      referencedColumns: ["id","workspace_id"]
    },{
      foreignKeyName: "store_ip_blocks_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"store_meta_configs": {
                  Row: {
                    "dataset_id": string,"enabled": boolean,"graph_version": string,"has_test_code": boolean,"has_token": boolean | null,"key_version": string | null,"lifecycle": boolean,"purchase_trigger": string,"secret": string | null,"store_id": string,"updated_at": string,"updated_by": string | null,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "dataset_id": string,"enabled"?: boolean,"graph_version": string,"has_test_code"?: boolean,"has_token"?: never,"key_version"?: string | null,"lifecycle"?: boolean,"purchase_trigger": string,"secret"?: string | null,"store_id": string,"updated_at"?: string,"updated_by"?: string | null,"workspace_id": string
                  }
                  Update: {
                    "dataset_id"?: string,"enabled"?: boolean,"graph_version"?: string,"has_test_code"?: boolean,"has_token"?: never,"key_version"?: string | null,"lifecycle"?: boolean,"purchase_trigger"?: string,"secret"?: string | null,"store_id"?: string,"updated_at"?: string,"updated_by"?: string | null,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "store_meta_configs_store_id_workspace_id_fkey"
      columns: ["store_id","workspace_id"]
isOneToOne: false
      referencedRelation: "stores"
      referencedColumns: ["id","workspace_id"]
    },{
      foreignKeyName: "store_meta_configs_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"store_pages": {
                  Row: {
                    "blocks": NonNullable<Json>,"created_at": string,"id": string,"kind": string,"product_id": string | null,"published_at": string | null,"seo": NonNullable<Json>,"slug": string,"status": string,"store_id": string,"title": string,"updated_at": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "blocks"?: NonNullable<Json>,"created_at"?: string,"id"?: string,"kind"?: string,"product_id"?: string | null,"published_at"?: string | null,"seo"?: NonNullable<Json>,"slug": string,"status"?: string,"store_id": string,"title": string,"updated_at"?: string,"workspace_id": string
                  }
                  Update: {
                    "blocks"?: NonNullable<Json>,"created_at"?: string,"id"?: string,"kind"?: string,"product_id"?: string | null,"published_at"?: string | null,"seo"?: NonNullable<Json>,"slug"?: string,"status"?: string,"store_id"?: string,"title"?: string,"updated_at"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "store_pages_product_id_workspace_id_fkey"
      columns: ["product_id","workspace_id"]
isOneToOne: false
      referencedRelation: "product_stats"
      referencedColumns: ["id","workspace_id"]
    },{
      foreignKeyName: "store_pages_product_id_workspace_id_fkey"
      columns: ["product_id","workspace_id"]
isOneToOne: false
      referencedRelation: "product_stock_stages"
      referencedColumns: ["product_id","workspace_id"]
    },{
      foreignKeyName: "store_pages_product_id_workspace_id_fkey"
      columns: ["product_id","workspace_id"]
isOneToOne: false
      referencedRelation: "product_stock_v"
      referencedColumns: ["product_id","workspace_id"]
    },{
      foreignKeyName: "store_pages_product_id_workspace_id_fkey"
      columns: ["product_id","workspace_id"]
isOneToOne: false
      referencedRelation: "product_variant_stock_v"
      referencedColumns: ["product_id","workspace_id"]
    },{
      foreignKeyName: "store_pages_product_id_workspace_id_fkey"
      columns: ["product_id","workspace_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id","workspace_id"]
    },{
      foreignKeyName: "store_pages_store_id_workspace_id_fkey"
      columns: ["store_id","workspace_id"]
isOneToOne: false
      referencedRelation: "stores"
      referencedColumns: ["id","workspace_id"]
    },{
      foreignKeyName: "store_pages_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"store_protection_settings": {
                  Row: {
                    "block_seconds": number | null,"distinct_phone_limit": number,"enabled": boolean,"store_id": string,"updated_at": string,"window_minutes": number,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "block_seconds"?: number | null,"distinct_phone_limit"?: number,"enabled"?: boolean,"store_id": string,"updated_at"?: string,"window_minutes"?: number,"workspace_id": string
                  }
                  Update: {
                    "block_seconds"?: number | null,"distinct_phone_limit"?: number,"enabled"?: boolean,"store_id"?: string,"updated_at"?: string,"window_minutes"?: number,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "store_protection_settings_store_id_workspace_id_fkey"
      columns: ["store_id","workspace_id"]
isOneToOne: false
      referencedRelation: "stores"
      referencedColumns: ["id","workspace_id"]
    },{
      foreignKeyName: "store_protection_settings_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"stores": {
                  Row: {
                    "created_at": string,"id": string,"name": string,"settings": NonNullable<Json>,"slug": string,"status": string,"theme": string,"updated_at": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"name": string,"settings"?: NonNullable<Json>,"slug": string,"status"?: string,"theme"?: string,"updated_at"?: string,"workspace_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"name"?: string,"settings"?: NonNullable<Json>,"slug"?: string,"status"?: string,"theme"?: string,"updated_at"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "stores_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"task_comments": {
                  Row: {
                    "author_id": string | null,"body": string,"created_at": string,"id": string,"task_id": string,"updated_at": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "author_id"?: string | null,"body": string,"created_at"?: string,"id": string,"task_id": string,"updated_at"?: string,"workspace_id": string
                  }
                  Update: {
                    "author_id"?: string | null,"body"?: string,"created_at"?: string,"id"?: string,"task_id"?: string,"updated_at"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "task_comments_author_id_fkey"
      columns: ["author_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["user_id"]
    },{
      foreignKeyName: "task_comments_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "task_comments_workspace_id_task_id_fkey"
      columns: ["workspace_id","task_id"]
isOneToOne: false
      referencedRelation: "tasks"
      referencedColumns: ["workspace_id","id"]
    }
                  ]
                },"tasks": {
                  Row: {
                    "created_at": string,"created_by": string | null,"due_date": string | null,"id": string,"meeting_id": string | null,"owner": string | null,"priority": Database["public"]['Enums']["task_priority"],"product_id": string | null,"status": Database["public"]['Enums']["task_status"],"title": string,"updated_at": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"due_date"?: string | null,"id"?: string,"meeting_id"?: string | null,"owner"?: string | null,"priority"?: Database["public"]['Enums']["task_priority"],"product_id"?: string | null,"status"?: Database["public"]['Enums']["task_status"],"title": string,"updated_at"?: string,"workspace_id": string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"due_date"?: string | null,"id"?: string,"meeting_id"?: string | null,"owner"?: string | null,"priority"?: Database["public"]['Enums']["task_priority"],"product_id"?: string | null,"status"?: Database["public"]['Enums']["task_status"],"title"?: string,"updated_at"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "tasks_meeting_id_fkey"
      columns: ["meeting_id"]
isOneToOne: false
      referencedRelation: "meetings"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tasks_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "product_stats"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tasks_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "product_stock_stages"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "tasks_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "product_stock_v"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "tasks_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "product_variant_stock_v"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "tasks_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tasks_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"tracking_browse_limits": {
                  Row: {
                    "ip_bucket": string,"requests": number,"starts_at": string,"store_id": string,"updated_at": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "ip_bucket": string,"requests": number,"starts_at": string,"store_id": string,"updated_at"?: string,"workspace_id": string
                  }
                  Update: {
                    "ip_bucket"?: string,"requests"?: number,"starts_at"?: string,"store_id"?: string,"updated_at"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "tracking_browse_limits_store_id_workspace_id_fkey"
      columns: ["store_id","workspace_id"]
isOneToOne: false
      referencedRelation: "stores"
      referencedColumns: ["id","workspace_id"]
    },{
      foreignKeyName: "tracking_browse_limits_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"tracking_event_deliveries": {
                  Row: {
                    "attempt": number,"event_id": string,"finished_at": string | null,"id": string,"lease": string,"outcome": string,"started_at": string,"store_id": string,"updated_at": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attempt": number,"event_id": string,"finished_at"?: string | null,"id"?: string,"lease": string,"outcome"?: string,"started_at"?: string,"store_id": string,"updated_at"?: string,"workspace_id": string
                  }
                  Update: {
                    "attempt"?: number,"event_id"?: string,"finished_at"?: string | null,"id"?: string,"lease"?: string,"outcome"?: string,"started_at"?: string,"store_id"?: string,"updated_at"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "tracking_event_deliveries_event_id_store_id_workspace_id_fkey"
      columns: ["event_id","store_id","workspace_id"]
isOneToOne: false
      referencedRelation: "tracking_events"
      referencedColumns: ["id","store_id","workspace_id"]
    },{
      foreignKeyName: "tracking_event_deliveries_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"tracking_events": {
                  Row: {
                    "attempts": number,"consent": boolean,"dataset_id": string,"event_id": string,"event_name": string,"event_time": string,"first_attempt_at": string | null,"id": string,"lease": string | null,"lease_until": string | null,"match_signals": (string)[] | null,"next_attempt_at": string,"order_id": string | null,"payload": NonNullable<Json>,"sent_at": string | null,"status": string,"store_id": string,"updated_at": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts"?: number,"consent": boolean,"dataset_id": string,"event_id": string,"event_name": string,"event_time": string,"first_attempt_at"?: string | null,"id"?: string,"lease"?: string | null,"lease_until"?: string | null,"match_signals"?: never,"next_attempt_at"?: string,"order_id"?: string | null,"payload": NonNullable<Json>,"sent_at"?: string | null,"status"?: string,"store_id": string,"updated_at"?: string,"workspace_id": string
                  }
                  Update: {
                    "attempts"?: number,"consent"?: boolean,"dataset_id"?: string,"event_id"?: string,"event_name"?: string,"event_time"?: string,"first_attempt_at"?: string | null,"id"?: string,"lease"?: string | null,"lease_until"?: string | null,"match_signals"?: never,"next_attempt_at"?: string,"order_id"?: string | null,"payload"?: NonNullable<Json>,"sent_at"?: string | null,"status"?: string,"store_id"?: string,"updated_at"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "tracking_events_order_id_store_id_workspace_id_fkey"
      columns: ["order_id","store_id","workspace_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id","store_id","workspace_id"]
    },{
      foreignKeyName: "tracking_events_store_id_workspace_id_fkey"
      columns: ["store_id","workspace_id"]
isOneToOne: false
      referencedRelation: "stores"
      referencedColumns: ["id","workspace_id"]
    },{
      foreignKeyName: "tracking_events_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"webhook_events": {
                  Row: {
                    "created_at": string,"error": string | null,"external_id": string | null,"id": string,"payload": NonNullable<Json>,"processed_at": string | null,"provider": Database["public"]['Enums']["integration_provider"],"signature_ok": boolean,"workspace_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"error"?: string | null,"external_id"?: string | null,"id"?: string,"payload": NonNullable<Json>,"processed_at"?: string | null,"provider": Database["public"]['Enums']["integration_provider"],"signature_ok"?: boolean,"workspace_id"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"error"?: string | null,"external_id"?: string | null,"id"?: string,"payload"?: NonNullable<Json>,"processed_at"?: string | null,"provider"?: Database["public"]['Enums']["integration_provider"],"signature_ok"?: boolean,"workspace_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "webhook_events_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"wilaya_communes": {
                  Row: {
                    "name": string,"updated_at": string,"wilaya_code": number,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "name": string,"updated_at"?: string,"wilaya_code": number,"workspace_id": string
                  }
                  Update: {
                    "name"?: string,"updated_at"?: string,"wilaya_code"?: number,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "wilaya_communes_wilaya_code_fkey"
      columns: ["wilaya_code"]
isOneToOne: false
      referencedRelation: "wilayas"
      referencedColumns: ["code"]
    },{
      foreignKeyName: "wilaya_communes_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"wilaya_fees": {
                  Row: {
                    "home_fee": number,"priced": boolean,"stop_shipping": boolean,"stopdesk_available": boolean,"stopdesk_fee": number,"updated_at": string,"wilaya_code": number,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "home_fee"?: number,"priced"?: boolean,"stop_shipping"?: boolean,"stopdesk_available"?: boolean,"stopdesk_fee"?: number,"updated_at"?: string,"wilaya_code": number,"workspace_id": string
                  }
                  Update: {
                    "home_fee"?: number,"priced"?: boolean,"stop_shipping"?: boolean,"stopdesk_available"?: boolean,"stopdesk_fee"?: number,"updated_at"?: string,"wilaya_code"?: number,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "wilaya_fees_wilaya_code_fkey"
      columns: ["wilaya_code"]
isOneToOne: false
      referencedRelation: "wilayas"
      referencedColumns: ["code"]
    },{
      foreignKeyName: "wilaya_fees_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"wilayas": {
                  Row: {
                    "code": number,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "code": number,"name": string
                  }
                  Update: {
                    "code"?: number,"name"?: string
                  }
                  Relationships: [
                    
                  ]
                },"workspaces": {
                  Row: {
                    "created_at": string,"id": string,"name": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"name": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"name"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"zr_shipments": {
                  Row: {
                    "created_at": string,"is_return": boolean | null,"last_synced_at": string | null,"occurred_at": string | null,"order_id": string,"parcel_id": string,"pushed_at": string,"situation": string | null,"situation_at": string | null,"state": string | null,"state_slug": string | null,"state_updated_at": string | null,"tracking_number": string | null,"updated_at": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"is_return"?: boolean | null,"last_synced_at"?: string | null,"occurred_at"?: string | null,"order_id": string,"parcel_id": string,"pushed_at"?: string,"situation"?: string | null,"situation_at"?: string | null,"state"?: string | null,"state_slug"?: string | null,"state_updated_at"?: string | null,"tracking_number"?: string | null,"updated_at"?: string,"workspace_id": string
                  }
                  Update: {
                    "created_at"?: string,"is_return"?: boolean | null,"last_synced_at"?: string | null,"occurred_at"?: string | null,"order_id"?: string,"parcel_id"?: string,"pushed_at"?: string,"situation"?: string | null,"situation_at"?: string | null,"state"?: string | null,"state_slug"?: string | null,"state_updated_at"?: string | null,"tracking_number"?: string | null,"updated_at"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "zr_shipments_order_id_fkey"
      columns: ["order_id"]
isOneToOne: true
      referencedRelation: "orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "zr_shipments_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"zr_territories": {
                  Row: {
                    "code": number | null,"id": string,"level": string,"name": string,"parent_id": string | null,"synced_at": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "code"?: number | null,"id": string,"level": string,"name": string,"parent_id"?: string | null,"synced_at"?: string,"workspace_id": string
                  }
                  Update: {
                    "code"?: number | null,"id"?: string,"level"?: string,"name"?: string,"parent_id"?: string | null,"synced_at"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "zr_territories_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            "account_balances": {
                  Row: {
                    "account_id": string,"balance": number | null,"currency": Database["public"]['Enums']["currency_code"],"is_active": boolean,"low_balance_threshold": number,"name": string,"opening_balance": number,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                           "account_id"?: string | null,"balance"?: never,"currency"?: Database["public"]['Enums']["currency_code"] | null,"is_active"?: boolean | null,"low_balance_threshold"?: number | null,"name"?: string | null,"opening_balance"?: number | null,"workspace_id"?: string | null
                         }
                        Update: {
                           "account_id"?: string | null,"balance"?: never,"currency"?: Database["public"]['Enums']["currency_code"] | null,"is_active"?: boolean | null,"low_balance_threshold"?: number | null,"name"?: string | null,"opening_balance"?: number | null,"workspace_id"?: string | null
                         }
                        Relationships: [
                    {
      foreignKeyName: "accounts_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"agent_performance": {
                  Row: {
                    "avg_decision_time": string | null,"avg_delivery_time": string | null,"avg_total_time": string | null,"confirmed": number | null,"delivered": number | null,"lost": number | null,"orders_handled": number | null,"stage": string,"user_id": string | null,"workspace_id": string
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "orders_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"customer_delivery_stats": {
                  Row: {
                    "customer_id": string,"delivery_denominator": number | null,"delivery_matured": boolean | null,"delivery_numerator": number | null,"delivery_value": number | null,"lifetime_delivered_value_dzd": number | null,"workspace_id": string
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "customers_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"customer_product_stats": {
                  Row: {
                    "customer_id": string | null,"order_count": number | null,"product_id": string | null,"workspace_id": string
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "orders_customer_id_fkey"
      columns: ["customer_id"]
isOneToOne: false
      referencedRelation: "customer_delivery_stats"
      referencedColumns: ["customer_id"]
    },{
      foreignKeyName: "orders_customer_id_fkey"
      columns: ["customer_id"]
isOneToOne: false
      referencedRelation: "customer_stats"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "orders_customer_id_fkey"
      columns: ["customer_id"]
isOneToOne: false
      referencedRelation: "customers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "orders_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "product_stats"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "orders_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "product_stock_stages"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "orders_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "product_stock_v"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "orders_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "product_variant_stock_v"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "orders_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "orders_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"customer_stats": {
                  Row: {
                    "cancelled_orders": number | null,"commune": string | null,"confirmed_orders": number | null,"delivered_orders": number | null,"first_order_at": string | null,"history_scope": string | null,"id": string,"last_confirmation_status": Database["public"]['Enums']["confirmation_status"] | null,"last_delivery_status": Database["public"]['Enums']["delivery_status"] | null,"last_order_at": string | null,"name": string,"no_answer_orders": number | null,"phone": string,"returned_orders": number | null,"risk_reason": string | null,"risk_score": number | null,"risk_state": string | null,"total_orders": number | null,"wilaya_code": number | null,"workspace_id": string
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "customers_wilaya_code_fkey"
      columns: ["wilaya_code"]
isOneToOne: false
      referencedRelation: "wilayas"
      referencedColumns: ["code"]
    },{
      foreignKeyName: "customers_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"product_stats": {
                  Row: {
                    "ad_spend_dzd": number | null,"confirmation_rate": number | null,"delivery_rate": number | null,"expenses_dzd": number | null,"id": string,"name": string,"orders_confirmed": number | null,"orders_delivered": number | null,"orders_received": number | null,"orders_returned": number | null,"revenue_dzd": number | null,"sourcing_cost_dzd": number | null,"status": Database["public"]['Enums']["product_status"],"stock": number,"workspace_id": string
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "products_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"product_stock_stages": {
                  Row: {
                    "delivered": number | null,"in_stock": number,"on_road": number | null,"product_id": string,"reserved": number | null,"workspace_id": string
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "products_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"product_stock_v": {
                  Row: {
                    "delivered": number | null,"in_stock": number,"low": boolean | null,"on_road": number | null,"product_id": string,"reserved": number | null,"sellable": number | null,"workspace_id": string
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "products_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"product_variant_stock_v": {
                  Row: {
                    "count_needed": boolean | null,"not_assigned": number | null,"product_id": string,"total": number,"variant_count": number | null,"variants_total": number | null,"workspace_id": string
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "products_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"wilaya_stats": {
                  Row: {
                    "confirmed_orders": number | null,"delivered_orders": number | null,"delivery_rate": number | null,"returned_orders": number | null,"stop_shipping_auto": boolean | null,"stop_shipping_manual": boolean | null,"total_orders": number | null,"wilaya_code": number | null,"wilaya_name": string | null,"workspace_id": string
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "orders_wilaya_code_fkey"
      columns: ["wilaya_code"]
isOneToOne: false
      referencedRelation: "wilayas"
      referencedColumns: ["code"]
    },{
      foreignKeyName: "orders_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"workspace_performance": {
                  Row: {
                    "avg_decision_time": string | null,"avg_delivery_time": string | null,"avg_total_time": string | null,"workspace_id": string
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "orders_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Functions: {
            "acquire_shipment_dispatch":
{ Args: { "p_carrier": string,"p_courier_key": string,"p_link_only"?: boolean,"p_order_id": string,"p_store_id"?: string,"p_workspace_id": string }; Returns: string
                           },
"activate_store_domain":
{ Args: { "p_id": string,"p_store": string }; Returns: boolean
                           },
"add_task_comment":
{ Args: { "p_body": string,"p_id": string,"p_task": string }; Returns: string
                           },
"append_account_entry":
{ Args: { "p_account_id": string,"p_ad_spend_id"?: string,"p_amount": number,"p_category_id"?: string,"p_contact_id"?: string,"p_direction": string,"p_expense_id"?: string,"p_note"?: string,"p_occurred_on": string,"p_request_key"?: string }; Returns: string
                           },
"apply_delivery_prices":
{ Args: { "p": Json }; Returns: Json
                           },
"apply_shipment_tracking":
{ Args: { "p_live"?: boolean,"p_occurred_at": string,"p_provider_event_id"?: string,"p_shipment_id": string,"p_situation"?: string,"p_state": string,"p_workspace_id": string }; Returns: boolean
                           },
"apply_zr_state":
{ Args: { "p_is_return": boolean,"p_live"?: boolean,"p_occurred": string,"p_parcel": string,"p_situation": string,"p_slug": string,"p_state": string,"p_ws": string }; Returns: string
                           },
"attest_store_domain_tls":
{ Args: { "p_challenge": string,"p_evidence"?: string,"p_expires_at"?: string,"p_host": string,"p_id": string,"p_outcome": string,"p_provider"?: string }; Returns: boolean
                           },
"audit_is_secret_key":
{ Args: { "k": string }; Returns: boolean
                           },
"audit_redact":
{ Args: { "j": Json }; Returns: Json
                           } |
{ Args: { "depth": number,"j": Json }; Returns: Json
                           },
"block_store_ip":
{ Args: { "p_expires_at": string,"p_ip": string,"p_reason": string,"p_store": string }; Returns: string
                           },
"bootstrap_workspace":
{ Args: { "p_email": string,"p_workspace_name"?: string }; Returns: string
                           },
"change_store_order_variant":
{ Args: { "p_expected"?: Json,"p_line": string,"p_order": string,"p_variant": string }; Returns: Json
                           },
"chart_range_ok":
{ Args: { "p_from": string,"p_to": string }; Returns: boolean
                           },
"claim_dispatch_alerts":
{ Args: { "p_lease_seconds"?: number,"p_limit"?: number }; Returns: {
              "attempt_count": number,
"claim_state": string,
"created_at": string,
"delivered_at": string | null,
"destination_key": string,
"id": string,
"kind": string,
"lease_token": string | null,
"leased_until": string | null,
"max_attempts": number,
"next_attempt_at": string,
"operation_id": string,
"order_id": string,
"retry_base_seconds": number,
"status": string,
"updated_at": string,
"workspace_id": string
            }[]
                          SetofOptions: {
        from: "*"
        to: "dispatch_alerts"
        isOneToOne: false
        isSetofReturn: true
      } },
"claim_dzship_dispatch":
{ Args: { "p_order_id": string,"p_workspace_id": string }; Returns: boolean
                           },
"claim_meta_events":
{ Args: { "p_limit"?: number,"p_workspace"?: string }; Returns: {
              "attempts": number,
"consent": boolean,
"dataset_id": string,
"event_id": string,
"event_name": string,
"event_time": string,
"first_attempt_at": string | null,
"id": string,
"lease": string | null,
"lease_until": string | null,
"match_signals": (string)[] | null,
"next_attempt_at": string,
"order_id": string | null,
"payload": NonNullable<Json>,
"sent_at": string | null,
"status": string,
"store_id": string,
"updated_at": string,
"workspace_id": string
            }[]
                          SetofOptions: {
        from: "*"
        to: "tracking_events"
        isOneToOne: false
        isSetofReturn: true
      } },
"claim_notification_deliveries":
{ Args: { "p_limit"?: number,"p_workspace"?: string }; Returns: {
              "attempts": number,
"channel": string,
"data": NonNullable<Json>,
"event_key": string,
"id": string,
"last_error": string | null,
"lease": string | null,
"lease_until": string | null,
"locale": string,
"next_attempt": string,
"notification_id": string | null,
"status": string,
"updated_at": string,
"workspace_id": string
            }[]
                          SetofOptions: {
        from: "*"
        to: "notification_deliveries"
        isOneToOne: false
        isSetofReturn: true
      } },
"claim_telegram_help":
{ Args: { "p_chat": string,"p_workspace": string }; Returns: boolean
                           },
"confirmation_customer_score":
{ Args: { "p_order_id": string }; Returns: Json
                           },
"consume_checkout_attempt":
{ Args: { "p_ip_digest": string,"p_phone_digest": string,"p_store": string }; Returns: boolean
                           },
"consume_telegram_link":
{ Args: { "p_chat": string,"p_digest": string,"p_workspace": string }; Returns: boolean
                           },
"current_app_role":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"current_fx_rate":
{ Args: { "p_currency": Database["public"]['Enums']["currency_code"],"p_ws": string }; Returns: number
                           },
"current_workspace_id":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"dashboard_stats":
{ Args: { "p_agent"?: (string)[],"p_conf_agent"?: (string)[],"p_confirmation_status"?: (Database["public"]['Enums']["confirmation_status"])[],"p_deliv_agent"?: (string)[],"p_delivery_status"?: (Database["public"]['Enums']["delivery_status"])[],"p_from"?: string,"p_product"?: (string)[],"p_source"?: (Database["public"]['Enums']["order_source"])[],"p_to"?: string,"p_wilaya"?: (number)[] }; Returns: Json
                           },
"deactivate_store_domain":
{ Args: { "p_id": string,"p_store": string }; Returns: boolean
                           },
"delivery_fee_for":
{ Args: { "p_type": string,"p_wilaya": number,"p_ws": string }; Returns: number
                           },
"enqueue_dispatch_alerts":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"finish_dispatch_alert":
{ Args: { "p_alert_id": string,"p_delivered": boolean,"p_error_code"?: string,"p_lease_token": string,"p_response_status"?: number }; Returns: boolean
                           },
"finish_dzship_dispatch":
{ Args: { "p_courier_key": string,"p_order_id": string,"p_parcel_id": string,"p_tracking_number": string,"p_workspace_id": string }; Returns: string
                           },
"finish_meta_event":
{ Args: { "p_id": string,"p_lease": string,"p_result": string }; Returns: boolean
                           },
"finish_notification_delivery":
{ Args: { "p_delay"?: number,"p_error"?: string,"p_id": string,"p_lease": string,"p_outcome": string }; Returns: boolean
                           },
"is_admin":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"issue_telegram_link":
{ Args: { "p_digest": string }; Returns: undefined
                           },
"kpi_by_commune":
{ Args: { "p_filters"?: Json,"p_from"?: string,"p_product"?: (string)[],"p_to"?: string,"p_wilaya": number }; Returns: {
              "commune": string,"commune_key": string,"extras": Json,"rates": Json
            }[]
                           },
"kpi_by_product":
{ Args: { "p_filters"?: Json,"p_from"?: string,"p_product"?: (string)[],"p_to"?: string }; Returns: {
              "product_id": string,"product_name": string,"rates": Json
            }[]
                           },
"kpi_by_weekday_hour":
{ Args: { "p_filters"?: Json,"p_from"?: string,"p_product"?: (string)[],"p_to"?: string }; Returns: {
              "bucket": number,"kind": string,"rates": Json
            }[]
                           },
"kpi_by_wilaya":
{ Args: { "p_filters"?: Json,"p_from"?: string,"p_product"?: (string)[],"p_to"?: string }; Returns: {
              "extras": Json,"rates": Json,"wilaya_code": number,"wilaya_name": string
            }[]
                           },
"kpi_daily":
{ Args: { "p_filters"?: Json,"p_from"?: string,"p_product"?: (string)[],"p_to"?: string }; Returns: {
              "day": string,"immature": boolean,"money": Json,"rates": Json
            }[]
                           },
"kpi_drill_orders":
{ Args: { "p_commune_key"?: string,"p_delivery_type"?: string,"p_filters"?: Json,"p_from"?: string,"p_limit"?: number,"p_metric": string,"p_offset"?: number,"p_product"?: (string)[],"p_to"?: string,"p_unknown"?: boolean,"p_wilaya"?: number }; Returns: {
              "id": string,"total": number
            }[]
                           },
"kpi_group_extras":
{ Args: { "p_order_ids": (string)[] }; Returns: Json
                           },
"kpi_lines":
{ Args: { "p_filtered": boolean,"p_from": string,"p_order_ids": (string)[],"p_product": (string)[],"p_to": string }; Returns: Json
                           },
"kpi_metric":
{ Args: { "p_den": number,"p_num": number,"p_unresolved": number }; Returns: Json
                           },
"kpi_order_set":
{ Args: { "p_filters"?: Json,"p_from"?: string,"p_product"?: (string)[],"p_to"?: string }; Returns: {
              "id": string
            }[]
                           },
"kpi_outcomes":
{ Args: { "p_filters"?: Json,"p_from"?: string,"p_product"?: (string)[],"p_to"?: string }; Returns: {
              "n": number,"outcome": string
            }[]
                           },
"kpi_rates":
{ Args: { "p_from"?: string,"p_order_ids": (string)[],"p_to"?: string }; Returns: Json
                           },
"kpi_set_rates":
{ Args: { "p_filters"?: Json,"p_from"?: string,"p_product"?: (string)[],"p_to"?: string }; Returns: Json
                           },
"kpi_summary":
{ Args: { "p_from"?: string,"p_product"?: string,"p_to"?: string }; Returns: Json
                           },
"mark_dispatch_uncertain":
{ Args: { "p_operation_id": string,"p_order_id": string,"p_workspace_id": string }; Returns: undefined
                           },
"mark_dzship_dispatch_uncertain":
{ Args: { "p_order_id": string,"p_workspace_id": string }; Returns: undefined
                           },
"normalize_dz_phone":
{ Args: { "p": string }; Returns: string
                           },
"notify_carrier_sync_failure":
{ Args: { "p_count": number,"p_workspace": string }; Returns: undefined
                           },
"order_merchandise":
{ Args: { "p_exact": number,"p_quantity": number,"p_unit": number }; Returns: number
                           },
"order_outcome":
{ Args: { "p_confirmation": string,"p_delivery": string,"p_swapped": string }; Returns: string
                           },
"order_stock_target":
{ Args: { "p_confirmation": Database["public"]['Enums']["confirmation_status"],"p_linked_original": boolean,"p_qty": number,"p_replacement": boolean,"p_status": Database["public"]['Enums']["delivery_status"] }; Returns: number
                           },
"pnl_by_product":
{ Args: { "p_from"?: string,"p_to"?: string }; Returns: {
              "kpi": Json,"pnl": Json,"product_id": string
            }[]
                           },
"pnl_lines":
{ Args: { "p_filtered": boolean,"p_from": string,"p_order_ids": (string)[],"p_product": (string)[],"p_to": string }; Returns: Json
                           },
"pnl_summary":
{ Args: { "p_from"?: string,"p_product"?: string,"p_to"?: string }; Returns: Json
                           },
"post_legacy_accounts":
{ Args: { "p_mappings"?: Json }; Returns: (string)[]
                           },
"preview_legacy_accounts":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"read_notifications":
{ Args: { "p_id"?: string }; Returns: undefined
                           },
"record_dzship_observation":
{ Args: { "p_courier_key": string,"p_order_id": string,"p_parcel_id": string,"p_tracking_number": string,"p_workspace_id": string }; Returns: undefined
                           },
"record_store_domain_verification":
{ Args: { "p_challenge": string,"p_host": string,"p_id": string,"p_store": string,"p_workspace": string }; Returns: boolean
                           },
"recover_dzship_dispatch":
{ Args: { "p_order_id": string,"p_workspace_id": string }; Returns: string
                           },
"refresh_my_notifications":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"refresh_team_notifications":
{ Args: { "p_workspace"?: string }; Returns: undefined
                           },
"remap_legacy_account":
{ Args: { "p_conversions"?: Json,"p_expected_mapping_id": string,"p_kind": string,"p_legacy_account_id": string }; Returns: string
                           },
"request_dispatch_reconciliation":
{ Args: { "p_actor": string,"p_order_id": string,"p_reason": string,"p_workspace_id": string }; Returns: string
                           },
"requote_store_basket":
{ Args: { "p_expected"?: Json,"p_order": string,"p_pieces": Json }; Returns: Json
                           },
"reserve_tracking_browse_slot":
{ Args: { "p_bucket": string,"p_store": string,"p_workspace": string }; Returns: boolean
                           },
"reset_store_domain":
{ Args: { "p_id": string,"p_store": string }; Returns: boolean
                           },
"retry_meta_event":
{ Args: { "p_event": string,"p_expected": string }; Returns: boolean
                           },
"reverse_account_entry":
{ Args: { "p_entry_id": string,"p_note"?: string,"p_occurred_on": string,"p_request_key": string }; Returns: string
                           },
"save_product_offers":
{ Args: { "p_bump": Json,"p_offers": Json,"p_product": string }; Returns: (string)[]
                           },
"save_product_pricing":
{ Args: { "p_compare_at"?: number,"p_deltas": Json,"p_mode": string,"p_overrides": Json,"p_product": string }; Returns: undefined
                           },
"save_store_protection":
{ Args: { "p_block_seconds": number,"p_distinct_phone_limit": number,"p_enabled": boolean,"p_expected": string,"p_store": string,"p_window_minutes": number }; Returns: boolean
                           },
"save_variant_config":
{ Args: { "p_config": Json,"p_product": string }; Returns: undefined
                           },
"seed_confirmation_callbacks":
{ Args: { "ws": string }; Returns: undefined
                           },
"seed_confirmation_kanban":
{ Args: { "ws": string }; Returns: undefined
                           },
"seed_order_views":
{ Args: { "ws": string }; Returns: undefined
                           },
"seed_workspace":
{ Args: { "p_ws": string }; Returns: undefined
                           },
"set_order_callback":
{ Args: { "p_callback_at": string,"p_order_id": string }; Returns: undefined
                           },
"size_set_items_ok":
{ Args: { "p_items": (string)[] }; Returns: boolean
                           },
"stock_count_variants":
{ Args: { "p_counts": Json,"p_product": string }; Returns: number
                           },
"stock_order_reasons":
{ Args: Record<PropertyKey, never>; Returns: (Database["public"]['Enums']["stock_reason"])[]
                           },
"stock_reconcile_order":
{ Args: { "p_old_confirmation"?: Database["public"]['Enums']["confirmation_status"],"p_old_status": Database["public"]['Enums']["delivery_status"],"p_order_id": string,"p_product": string,"p_reason": Database["public"]['Enums']["stock_reason"] }; Returns: undefined
                           },
"stop_telegram_chat":
{ Args: { "p_chat": string,"p_workspace": string }; Returns: undefined
                           },
"submit_store_checkout":
{ Args: { "p_attribution"?: Json,"p_buyer": Json,"p_context"?: Json,"p_digest": string,"p_ip_digest": string,"p_page": string,"p_phone_digest": string,"p_quote": Json,"p_request": string,"p_store": string }; Returns: Json
                           },
"swap_order":
{ Args: { "p_address": string,"p_commune": string,"p_customer_id": string,"p_customer_name": string,"p_customer_phone": string,"p_order_id": string,"p_wilaya_code": number }; Returns: string
                           },
"transfer_account_funds":
{ Args: { "p_amount_in": number,"p_amount_out": number,"p_from_account_id": string,"p_note"?: string,"p_occurred_on": string,"p_rate_dzd"?: number,"p_request_key": string,"p_to_account_id": string }; Returns: string
                           },
"transition_order_status":
{ Args: { "p_confirmation_comment"?: string,"p_confirmation_status"?: Database["public"]['Enums']["confirmation_status"],"p_delivery_status"?: Database["public"]['Enums']["delivery_status"],"p_order_id": string }; Returns: boolean
                           } |
{ Args: { "p_confirmation_comment": string,"p_confirmation_status": Database["public"]['Enums']["confirmation_status"],"p_delivery_status": Database["public"]['Enums']["delivery_status"],"p_order_id": string,"p_preserve_confirmation_comment": boolean }; Returns: boolean
                           },
"unblock_store_ip":
{ Args: { "p_block": string,"p_store": string }; Returns: boolean
                           },
"unlink_telegram":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"variant_label":
{ Args: { "p_variant": string }; Returns: string
                           }
          }
          Enums: {
            "ad_kind": "test"|"scaling","app_role": "admin"|"confirmation_agent"|"delivery_agent","cash_status": "collected"|"deposited","confirmation_status": "wait_for_confirmation"|"no_answer"|"closed_phone"|"cancelled"|"confirmed","currency_code": "DZD"|"USD"|"EUR"|"USDT","delivery_fee_source": "payload"|"wilaya_table"|"manual","delivery_status": "wait_for_deposit"|"bureau_deposited"|"in_transit"|"out_for_delivery"|"stop_desk_waiting"|"delivered"|"cancelled"|"delayed"|"returning"|"returned"|"exchange"|"swap","delivery_type": "home"|"stopdesk","expense_category": "shooting"|"packaging"|"sampling"|"confirmation"|"delivery"|"test_ads"|"scaling_ads"|"other","integration_provider": "shopify"|"lightfunnels"|"zrexpress"|"telegram"|"ntfy","meeting_status": "planned"|"held"|"cancelled","order_source": "shopify"|"lightfunnels"|"manual"|"store","product_status": "to_be_tested"|"tested"|"confirmed"|"cancelled","stock_reason": "purchase"|"correction"|"delivered"|"returned"|"order_confirmed"|"order_reverted"|"order_returned"|"order_stock_sync"|"order_swapped"|"order_shipped"|"stock_count","supplier_type": "shooting_studio"|"atelier_couture"|"emballage"|"other","task_priority": "low"|"medium"|"high","task_status": "todo"|"doing"|"blocked"|"done"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            "ad_kind": ["test", "scaling"],"app_role": ["admin", "confirmation_agent", "delivery_agent"],"cash_status": ["collected", "deposited"],"confirmation_status": ["wait_for_confirmation", "no_answer", "closed_phone", "cancelled", "confirmed"],"currency_code": ["DZD", "USD", "EUR", "USDT"],"delivery_fee_source": ["payload", "wilaya_table", "manual"],"delivery_status": ["wait_for_deposit", "bureau_deposited", "in_transit", "out_for_delivery", "stop_desk_waiting", "delivered", "cancelled", "delayed", "returning", "returned", "exchange", "swap"],"delivery_type": ["home", "stopdesk"],"expense_category": ["shooting", "packaging", "sampling", "confirmation", "delivery", "test_ads", "scaling_ads", "other"],"integration_provider": ["shopify", "lightfunnels", "zrexpress", "telegram", "ntfy"],"meeting_status": ["planned", "held", "cancelled"],"order_source": ["shopify", "lightfunnels", "manual", "store"],"product_status": ["to_be_tested", "tested", "confirmed", "cancelled"],"stock_reason": ["purchase", "correction", "delivered", "returned", "order_confirmed", "order_reverted", "order_returned", "order_stock_sync", "order_swapped", "order_shipped", "stock_count"],"supplier_type": ["shooting_studio", "atelier_couture", "emballage", "other"],"task_priority": ["low", "medium", "high"],"task_status": ["todo", "doing", "blocked", "done"]
          }
        }
} as const
