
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
            "admin_push_subscriptions": {
                  Row: {
                    "auth": string,"auth_user_id": string,"created_at": string,"endpoint": string,"id": number,"p256dh": string,"user_agent": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "auth": string,"auth_user_id": string,"created_at"?: string,"endpoint": string,"id"?: number,"p256dh": string,"user_agent"?: string | null
                  }
                  Update: {
                    "auth"?: string,"auth_user_id"?: string,"created_at"?: string,"endpoint"?: string,"id"?: number,"p256dh"?: string,"user_agent"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"admins": {
                  Row: {
                    "auth_user_id": string,"created_at": string,"display_name": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "auth_user_id": string,"created_at"?: string,"display_name"?: string | null
                  }
                  Update: {
                    "auth_user_id"?: string,"created_at"?: string,"display_name"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"categories": {
                  Row: {
                    "id": number,"is_active": boolean,"kind": Database["public"]['Enums']["category_kind"],"name": string,"sort_order": number
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: never,"is_active"?: boolean,"kind"?: Database["public"]['Enums']["category_kind"],"name": string,"sort_order"?: number
                  }
                  Update: {
                    "id"?: never,"is_active"?: boolean,"kind"?: Database["public"]['Enums']["category_kind"],"name"?: string,"sort_order"?: number
                  }
                  Relationships: [
                    
                  ]
                },"closed_dates": {
                  Row: {
                    "created_at": string,"day": string,"kind": string,"label": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"day": string,"kind"?: string,"label"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"day"?: string,"kind"?: string,"label"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"conversations": {
                  Row: {
                    "admin_last_read_at": string | null,"channel": string,"created_at": string,"customer_id": number | null,"customer_last_read_at": string | null,"guest_token": string | null,"handled_by": string,"id": number,"last_message_at": string,"status": Database["public"]['Enums']["conv_status"]
                  }
                  ComputedFields: never
                  Insert: {
                    "admin_last_read_at"?: string | null,"channel"?: string,"created_at"?: string,"customer_id"?: number | null,"customer_last_read_at"?: string | null,"guest_token"?: string | null,"handled_by"?: string,"id"?: never,"last_message_at"?: string,"status"?: Database["public"]['Enums']["conv_status"]
                  }
                  Update: {
                    "admin_last_read_at"?: string | null,"channel"?: string,"created_at"?: string,"customer_id"?: number | null,"customer_last_read_at"?: string | null,"guest_token"?: string | null,"handled_by"?: string,"id"?: never,"last_message_at"?: string,"status"?: Database["public"]['Enums']["conv_status"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "conversations_customer_id_fkey"
      columns: ["customer_id"]
isOneToOne: true
      referencedRelation: "customers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "conversations_customer_id_fkey"
      columns: ["customer_id"]
isOneToOne: true
      referencedRelation: "v_customer_summary"
      referencedColumns: ["customer_id"]
    }
                  ]
                },"customer_addresses": {
                  Row: {
                    "address": string,"created_at": string,"customer_id": number,"id": number,"is_default": boolean,"label": string | null,"last_delivery_fee": number | null,"last_delivery_fee_note": string | null,"last_fee_at": string | null,"lat": number | null,"lng": number | null,"locate_note": string | null,"recipient_name": string,"recipient_phone": string
                  }
                  ComputedFields: never
                  Insert: {
                    "address": string,"created_at"?: string,"customer_id": number,"id"?: never,"is_default"?: boolean,"label"?: string | null,"last_delivery_fee"?: number | null,"last_delivery_fee_note"?: string | null,"last_fee_at"?: string | null,"lat"?: number | null,"lng"?: number | null,"locate_note"?: string | null,"recipient_name": string,"recipient_phone": string
                  }
                  Update: {
                    "address"?: string,"created_at"?: string,"customer_id"?: number,"id"?: never,"is_default"?: boolean,"label"?: string | null,"last_delivery_fee"?: number | null,"last_delivery_fee_note"?: string | null,"last_fee_at"?: string | null,"lat"?: number | null,"lng"?: number | null,"locate_note"?: string | null,"recipient_name"?: string,"recipient_phone"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "customer_addresses_customer_id_fkey"
      columns: ["customer_id"]
isOneToOne: false
      referencedRelation: "customers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "customer_addresses_customer_id_fkey"
      columns: ["customer_id"]
isOneToOne: false
      referencedRelation: "v_customer_summary"
      referencedColumns: ["customer_id"]
    }
                  ]
                },"customer_favorites": {
                  Row: {
                    "created_at": string,"customer_id": number,"product_id": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"customer_id": number,"product_id": number
                  }
                  Update: {
                    "created_at"?: string,"customer_id"?: number,"product_id"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "customer_favorites_customer_id_fkey"
      columns: ["customer_id"]
isOneToOne: false
      referencedRelation: "customers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "customer_favorites_customer_id_fkey"
      columns: ["customer_id"]
isOneToOne: false
      referencedRelation: "v_customer_summary"
      referencedColumns: ["customer_id"]
    },{
      foreignKeyName: "customer_favorites_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    }
                  ]
                },"customers": {
                  Row: {
                    "account_status": Database["public"]['Enums']["account_status"],"admin_note": string | null,"auth_user_id": string,"created_at": string,"display_name": string | null,"facebook_avatar_url": string | null,"facebook_name": string | null,"facebook_uid": string | null,"id": number,"must_change_pin": boolean,"phone": string | null,"pin_fail_count": number,"pin_locked_until": string | null,"verified_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "account_status"?: Database["public"]['Enums']["account_status"],"admin_note"?: string | null,"auth_user_id": string,"created_at"?: string,"display_name"?: string | null,"facebook_avatar_url"?: string | null,"facebook_name"?: string | null,"facebook_uid"?: string | null,"id"?: never,"must_change_pin"?: boolean,"phone"?: string | null,"pin_fail_count"?: number,"pin_locked_until"?: string | null,"verified_at"?: string | null
                  }
                  Update: {
                    "account_status"?: Database["public"]['Enums']["account_status"],"admin_note"?: string | null,"auth_user_id"?: string,"created_at"?: string,"display_name"?: string | null,"facebook_avatar_url"?: string | null,"facebook_name"?: string | null,"facebook_uid"?: string | null,"id"?: never,"must_change_pin"?: boolean,"phone"?: string | null,"pin_fail_count"?: number,"pin_locked_until"?: string | null,"verified_at"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"feedback": {
                  Row: {
                    "contact": string | null,"created_at": string,"customer_id": number | null,"id": number,"message": string,"order_id": number | null,"rating": number | null,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "contact"?: string | null,"created_at"?: string,"customer_id"?: number | null,"id"?: never,"message": string,"order_id"?: number | null,"rating"?: number | null,"status"?: string
                  }
                  Update: {
                    "contact"?: string | null,"created_at"?: string,"customer_id"?: number | null,"id"?: never,"message"?: string,"order_id"?: number | null,"rating"?: number | null,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "feedback_customer_id_fkey"
      columns: ["customer_id"]
isOneToOne: false
      referencedRelation: "customers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "feedback_customer_id_fkey"
      columns: ["customer_id"]
isOneToOne: false
      referencedRelation: "v_customer_summary"
      referencedColumns: ["customer_id"]
    },{
      foreignKeyName: "feedback_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "feedback_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "v_prep_board"
      referencedColumns: ["order_id"]
    }
                  ]
                },"load_adjustments": {
                  Row: {
                    "ends_at": string | null,"extra_orders": number,"extra_wait_min": number,"id": number,"note": string | null,"starts_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "ends_at"?: string | null,"extra_orders"?: number,"extra_wait_min"?: number,"id"?: never,"note"?: string | null,"starts_at"?: string
                  }
                  Update: {
                    "ends_at"?: string | null,"extra_orders"?: number,"extra_wait_min"?: number,"id"?: never,"note"?: string | null,"starts_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"menu_revision": {
                  Row: {
                    "id": number,"revision": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: number,"revision"?: number,"updated_at"?: string
                  }
                  Update: {
                    "id"?: number,"revision"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"message_refs": {
                  Row: {
                    "id": number,"message_id": number,"note": string | null,"order_id": number | null,"order_item_id": number | null,"product_id": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: never,"message_id": number,"note"?: string | null,"order_id"?: number | null,"order_item_id"?: number | null,"product_id"?: number | null
                  }
                  Update: {
                    "id"?: never,"message_id"?: number,"note"?: string | null,"order_id"?: number | null,"order_item_id"?: number | null,"product_id"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "message_refs_message_id_fkey"
      columns: ["message_id"]
isOneToOne: false
      referencedRelation: "messages"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "message_refs_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "message_refs_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "v_prep_board"
      referencedColumns: ["order_id"]
    },{
      foreignKeyName: "message_refs_order_item_id_fkey"
      columns: ["order_item_id"]
isOneToOne: false
      referencedRelation: "order_items"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "message_refs_order_item_id_fkey"
      columns: ["order_item_id"]
isOneToOne: false
      referencedRelation: "v_prep_board"
      referencedColumns: ["order_item_id"]
    },{
      foreignKeyName: "message_refs_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    }
                  ]
                },"messages": {
                  Row: {
                    "attachments": Json | null,"body": string,"bot_meta": Json | null,"conversation_id": number,"created_at": string,"expires_at": string | null,"id": number,"intent": string | null,"is_good_example": boolean,"kind": string,"proposal_id": number | null,"reply_to_id": number | null,"sender": Database["public"]['Enums']["sender_type"]
                  }
                  ComputedFields: never
                  Insert: {
                    "attachments"?: Json | null,"body"?: string,"bot_meta"?: Json | null,"conversation_id": number,"created_at"?: string,"expires_at"?: string | null,"id"?: never,"intent"?: string | null,"is_good_example"?: boolean,"kind"?: string,"proposal_id"?: number | null,"reply_to_id"?: number | null,"sender": Database["public"]['Enums']["sender_type"]
                  }
                  Update: {
                    "attachments"?: Json | null,"body"?: string,"bot_meta"?: Json | null,"conversation_id"?: number,"created_at"?: string,"expires_at"?: string | null,"id"?: never,"intent"?: string | null,"is_good_example"?: boolean,"kind"?: string,"proposal_id"?: number | null,"reply_to_id"?: number | null,"sender"?: Database["public"]['Enums']["sender_type"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "messages_conversation_id_fkey"
      columns: ["conversation_id"]
isOneToOne: false
      referencedRelation: "conversations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "messages_proposal_id_fkey"
      columns: ["proposal_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "messages_proposal_id_fkey"
      columns: ["proposal_id"]
isOneToOne: false
      referencedRelation: "v_prep_board"
      referencedColumns: ["order_id"]
    },{
      foreignKeyName: "messages_reply_to_id_fkey"
      columns: ["reply_to_id"]
isOneToOne: false
      referencedRelation: "messages"
      referencedColumns: ["id"]
    }
                  ]
                },"notifications": {
                  Row: {
                    "body": string,"created_at": string,"customer_id": number,"id": number,"order_id": number | null,"read_at": string | null,"type": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"created_at"?: string,"customer_id": number,"id"?: never,"order_id"?: number | null,"read_at"?: string | null,"type": string
                  }
                  Update: {
                    "body"?: string,"created_at"?: string,"customer_id"?: number,"id"?: never,"order_id"?: number | null,"read_at"?: string | null,"type"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notifications_customer_id_fkey"
      columns: ["customer_id"]
isOneToOne: false
      referencedRelation: "customers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_customer_id_fkey"
      columns: ["customer_id"]
isOneToOne: false
      referencedRelation: "v_customer_summary"
      referencedColumns: ["customer_id"]
    },{
      foreignKeyName: "notifications_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "v_prep_board"
      referencedColumns: ["order_id"]
    }
                  ]
                },"opening_hours": {
                  Row: {
                    "close_time": string,"dow": number,"id": number,"open_time": string
                  }
                  ComputedFields: never
                  Insert: {
                    "close_time": string,"dow": number,"id"?: never,"open_time": string
                  }
                  Update: {
                    "close_time"?: string,"dow"?: number,"id"?: never,"open_time"?: string
                  }
                  Relationships: [
                    
                  ]
                },"order_adjustments": {
                  Row: {
                    "amount": number,"created_at": string,"id": number,"label": string,"order_id": number,"sort_order": number
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"created_at"?: string,"id"?: never,"label": string,"order_id": number,"sort_order"?: number
                  }
                  Update: {
                    "amount"?: number,"created_at"?: string,"id"?: never,"label"?: string,"order_id"?: number,"sort_order"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "order_adjustments_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_adjustments_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "v_prep_board"
      referencedColumns: ["order_id"]
    }
                  ]
                },"order_counters": {
                  Row: {
                    "day": string,"last_no": number
                  }
                  ComputedFields: never
                  Insert: {
                    "day": string,"last_no"?: number
                  }
                  Update: {
                    "day"?: string,"last_no"?: number
                  }
                  Relationships: [
                    
                  ]
                },"order_events": {
                  Row: {
                    "actor": string,"created_at": string,"data": Json | null,"event": string,"id": number,"order_id": number
                  }
                  ComputedFields: never
                  Insert: {
                    "actor": string,"created_at"?: string,"data"?: Json | null,"event": string,"id"?: never,"order_id": number
                  }
                  Update: {
                    "actor"?: string,"created_at"?: string,"data"?: Json | null,"event"?: string,"id"?: never,"order_id"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "order_events_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_events_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "v_prep_board"
      referencedColumns: ["order_id"]
    }
                  ]
                },"order_item_variants": {
                  Row: {
                    "choice_id": number | null,"choice_name": string,"group_name": string,"id": number,"order_item_id": number,"price_delta": number
                  }
                  ComputedFields: never
                  Insert: {
                    "choice_id"?: number | null,"choice_name": string,"group_name": string,"id"?: never,"order_item_id": number,"price_delta"?: number
                  }
                  Update: {
                    "choice_id"?: number | null,"choice_name"?: string,"group_name"?: string,"id"?: never,"order_item_id"?: number,"price_delta"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "order_item_variants_choice_id_fkey"
      columns: ["choice_id"]
isOneToOne: false
      referencedRelation: "variant_choices"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_item_variants_order_item_id_fkey"
      columns: ["order_item_id"]
isOneToOne: false
      referencedRelation: "order_items"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_item_variants_order_item_id_fkey"
      columns: ["order_item_id"]
isOneToOne: false
      referencedRelation: "v_prep_board"
      referencedColumns: ["order_item_id"]
    }
                  ]
                },"order_items": {
                  Row: {
                    "base_price": number,"id": number,"is_made": boolean,"line_total": number,"note": string | null,"order_id": number,"parent_item_id": number | null,"product_id": number | null,"product_name": string,"quantity": number,"selection_key": string,"unit": string,"unit_price": number
                  }
                  ComputedFields: never
                  Insert: {
                    "base_price": number,"id"?: never,"is_made"?: boolean,"line_total": number,"note"?: string | null,"order_id": number,"parent_item_id"?: number | null,"product_id"?: number | null,"product_name": string,"quantity": number,"selection_key"?: string,"unit": string,"unit_price": number
                  }
                  Update: {
                    "base_price"?: number,"id"?: never,"is_made"?: boolean,"line_total"?: number,"note"?: string | null,"order_id"?: number,"parent_item_id"?: number | null,"product_id"?: number | null,"product_name"?: string,"quantity"?: number,"selection_key"?: string,"unit"?: string,"unit_price"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "order_items_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_items_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "v_prep_board"
      referencedColumns: ["order_id"]
    },{
      foreignKeyName: "order_items_parent_item_id_fkey"
      columns: ["parent_item_id"]
isOneToOne: false
      referencedRelation: "order_items"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_items_parent_item_id_fkey"
      columns: ["parent_item_id"]
isOneToOne: false
      referencedRelation: "v_prep_board"
      referencedColumns: ["order_item_id"]
    },{
      foreignKeyName: "order_items_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    }
                  ]
                },"orders": {
                  Row: {
                    "address_id": number | null,"adjustment_amount": number,"adjustment_note": string | null,"admin_route_note": string | null,"approved_at": string | null,"attention_reason": string | null,"awaiting_customer": boolean,"bill_snapshot": Json | null,"cancel_reason": string | null,"cancel_request_late": boolean,"cancel_request_reason": string | null,"cancel_requested_at": string | null,"cancelled_at": string | null,"code": string,"completed_at": string | null,"contact_facebook": string | null,"contact_name": string | null,"contact_phone": string | null,"created_at": string,"customer_confirmed_at": string | null,"customer_id": number | null,"delivery_address": string | null,"delivery_fee": number,"delivery_fee_mode": Database["public"]['Enums']["delivery_fee_mode"] | null,"delivery_fee_note": string | null,"delivery_lat": number | null,"delivery_lng": number | null,"delivery_recipient_name": string | null,"delivery_recipient_phone": string | null,"distance_km": number | null,"estimated_ready_at": string | null,"guest_token": string | null,"id": number,"idempotency_key": string | null,"internal_note": string | null,"last_reminded_at": string | null,"messenger_handoff_at": string | null,"needs_attention": boolean,"note": string | null,"paid_at": string | null,"payment_claimed_at": string | null,"payment_confirmed_at": string | null,"payment_method": Database["public"]['Enums']["payment_method"],"payment_status": Database["public"]['Enums']["payment_status"],"printed_at": string | null,"public_id": string,"ready_at": string | null,"request_expires_at": string | null,"request_reasons": (string)[],"request_reminder_count": number,"scheduled_for": string | null,"status": Database["public"]['Enums']["order_status"],"subtotal": number,"table_id": number | null,"total": number,"type": Database["public"]['Enums']["order_type"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "address_id"?: number | null,"adjustment_amount"?: number,"adjustment_note"?: string | null,"admin_route_note"?: string | null,"approved_at"?: string | null,"attention_reason"?: string | null,"awaiting_customer"?: boolean,"bill_snapshot"?: Json | null,"cancel_reason"?: string | null,"cancel_request_late"?: boolean,"cancel_request_reason"?: string | null,"cancel_requested_at"?: string | null,"cancelled_at"?: string | null,"code": string,"completed_at"?: string | null,"contact_facebook"?: string | null,"contact_name"?: string | null,"contact_phone"?: string | null,"created_at"?: string,"customer_confirmed_at"?: string | null,"customer_id"?: number | null,"delivery_address"?: string | null,"delivery_fee"?: number,"delivery_fee_mode"?: Database["public"]['Enums']["delivery_fee_mode"] | null,"delivery_fee_note"?: string | null,"delivery_lat"?: number | null,"delivery_lng"?: number | null,"delivery_recipient_name"?: string | null,"delivery_recipient_phone"?: string | null,"distance_km"?: number | null,"estimated_ready_at"?: string | null,"guest_token"?: string | null,"id"?: never,"idempotency_key"?: string | null,"internal_note"?: string | null,"last_reminded_at"?: string | null,"messenger_handoff_at"?: string | null,"needs_attention"?: boolean,"note"?: string | null,"paid_at"?: string | null,"payment_claimed_at"?: string | null,"payment_confirmed_at"?: string | null,"payment_method"?: Database["public"]['Enums']["payment_method"],"payment_status"?: Database["public"]['Enums']["payment_status"],"printed_at"?: string | null,"public_id"?: string,"ready_at"?: string | null,"request_expires_at"?: string | null,"request_reasons"?: (string)[],"request_reminder_count"?: number,"scheduled_for"?: string | null,"status"?: Database["public"]['Enums']["order_status"],"subtotal"?: number,"table_id"?: number | null,"total"?: number,"type": Database["public"]['Enums']["order_type"],"updated_at"?: string
                  }
                  Update: {
                    "address_id"?: number | null,"adjustment_amount"?: number,"adjustment_note"?: string | null,"admin_route_note"?: string | null,"approved_at"?: string | null,"attention_reason"?: string | null,"awaiting_customer"?: boolean,"bill_snapshot"?: Json | null,"cancel_reason"?: string | null,"cancel_request_late"?: boolean,"cancel_request_reason"?: string | null,"cancel_requested_at"?: string | null,"cancelled_at"?: string | null,"code"?: string,"completed_at"?: string | null,"contact_facebook"?: string | null,"contact_name"?: string | null,"contact_phone"?: string | null,"created_at"?: string,"customer_confirmed_at"?: string | null,"customer_id"?: number | null,"delivery_address"?: string | null,"delivery_fee"?: number,"delivery_fee_mode"?: Database["public"]['Enums']["delivery_fee_mode"] | null,"delivery_fee_note"?: string | null,"delivery_lat"?: number | null,"delivery_lng"?: number | null,"delivery_recipient_name"?: string | null,"delivery_recipient_phone"?: string | null,"distance_km"?: number | null,"estimated_ready_at"?: string | null,"guest_token"?: string | null,"id"?: never,"idempotency_key"?: string | null,"internal_note"?: string | null,"last_reminded_at"?: string | null,"messenger_handoff_at"?: string | null,"needs_attention"?: boolean,"note"?: string | null,"paid_at"?: string | null,"payment_claimed_at"?: string | null,"payment_confirmed_at"?: string | null,"payment_method"?: Database["public"]['Enums']["payment_method"],"payment_status"?: Database["public"]['Enums']["payment_status"],"printed_at"?: string | null,"public_id"?: string,"ready_at"?: string | null,"request_expires_at"?: string | null,"request_reasons"?: (string)[],"request_reminder_count"?: number,"scheduled_for"?: string | null,"status"?: Database["public"]['Enums']["order_status"],"subtotal"?: number,"table_id"?: number | null,"total"?: number,"type"?: Database["public"]['Enums']["order_type"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "orders_address_id_fkey"
      columns: ["address_id"]
isOneToOne: false
      referencedRelation: "customer_addresses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "orders_customer_id_fkey"
      columns: ["customer_id"]
isOneToOne: false
      referencedRelation: "customers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "orders_customer_id_fkey"
      columns: ["customer_id"]
isOneToOne: false
      referencedRelation: "v_customer_summary"
      referencedColumns: ["customer_id"]
    },{
      foreignKeyName: "orders_table_id_fkey"
      columns: ["table_id"]
isOneToOne: false
      referencedRelation: "tables"
      referencedColumns: ["id"]
    }
                  ]
                },"payments": {
                  Row: {
                    "amount": number,"created_at": string,"id": number,"method": Database["public"]['Enums']["payment_method"],"order_id": number,"paid_at": string | null,"provider_txn_id": string | null,"raw": Json | null,"status": Database["public"]['Enums']["payment_status"]
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"created_at"?: string,"id"?: never,"method": Database["public"]['Enums']["payment_method"],"order_id": number,"paid_at"?: string | null,"provider_txn_id"?: string | null,"raw"?: Json | null,"status"?: Database["public"]['Enums']["payment_status"]
                  }
                  Update: {
                    "amount"?: number,"created_at"?: string,"id"?: never,"method"?: Database["public"]['Enums']["payment_method"],"order_id"?: number,"paid_at"?: string | null,"provider_txn_id"?: string | null,"raw"?: Json | null,"status"?: Database["public"]['Enums']["payment_status"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "payments_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payments_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "v_prep_board"
      referencedColumns: ["order_id"]
    }
                  ]
                },"product_topping_suggestions": {
                  Row: {
                    "product_id": number,"sort_order": number,"topping_id": number
                  }
                  ComputedFields: never
                  Insert: {
                    "product_id": number,"sort_order"?: number,"topping_id": number
                  }
                  Update: {
                    "product_id"?: number,"sort_order"?: number,"topping_id"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "product_topping_suggestions_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "product_topping_suggestions_topping_id_fkey"
      columns: ["topping_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    }
                  ]
                },"products": {
                  Row: {
                    "base_price": number,"category_id": number,"created_at": string,"description": string | null,"id": number,"image_url": string | null,"is_active": boolean,"is_available": boolean,"is_featured": boolean,"name": string,"sort_order": number,"unit": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "base_price": number,"category_id": number,"created_at"?: string,"description"?: string | null,"id"?: never,"image_url"?: string | null,"is_active"?: boolean,"is_available"?: boolean,"is_featured"?: boolean,"name": string,"sort_order"?: number,"unit"?: string,"updated_at"?: string
                  }
                  Update: {
                    "base_price"?: number,"category_id"?: number,"created_at"?: string,"description"?: string | null,"id"?: never,"image_url"?: string | null,"is_active"?: boolean,"is_available"?: boolean,"is_featured"?: boolean,"name"?: string,"sort_order"?: number,"unit"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "products_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "categories"
      referencedColumns: ["id"]
    }
                  ]
                },"push_subscriptions": {
                  Row: {
                    "auth": string,"created_at": string,"customer_id": number | null,"endpoint": string,"guest_token": string | null,"id": number,"p256dh": string,"user_agent": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "auth": string,"created_at"?: string,"customer_id"?: number | null,"endpoint": string,"guest_token"?: string | null,"id"?: never,"p256dh": string,"user_agent"?: string | null
                  }
                  Update: {
                    "auth"?: string,"created_at"?: string,"customer_id"?: number | null,"endpoint"?: string,"guest_token"?: string | null,"id"?: never,"p256dh"?: string,"user_agent"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "push_subscriptions_customer_id_fkey"
      columns: ["customer_id"]
isOneToOne: false
      referencedRelation: "customers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "push_subscriptions_customer_id_fkey"
      columns: ["customer_id"]
isOneToOne: false
      referencedRelation: "v_customer_summary"
      referencedColumns: ["customer_id"]
    }
                  ]
                },"qr_codes": {
                  Row: {
                    "created_at": string,"expires_at": string | null,"id": number,"is_active": boolean,"purpose": string,"table_id": number | null,"token": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"expires_at"?: string | null,"id"?: never,"is_active"?: boolean,"purpose": string,"table_id"?: number | null,"token": string
                  }
                  Update: {
                    "created_at"?: string,"expires_at"?: string | null,"id"?: never,"is_active"?: boolean,"purpose"?: string,"table_id"?: number | null,"token"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "qr_codes_table_id_fkey"
      columns: ["table_id"]
isOneToOne: false
      referencedRelation: "tables"
      referencedColumns: ["id"]
    }
                  ]
                },"qr_key_history": {
                  Row: {
                    "action": string,"changed_at": string,"changed_by": string,"changed_by_name": string,"id": number
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"changed_at"?: string,"changed_by": string,"changed_by_name": string,"id"?: never
                  }
                  Update: {
                    "action"?: string,"changed_at"?: string,"changed_by"?: string,"changed_by_name"?: string,"id"?: never
                  }
                  Relationships: [
                    
                  ]
                },"quick_order_items": {
                  Row: {
                    "created_at": string,"product_id": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"product_id": number
                  }
                  Update: {
                    "created_at"?: string,"product_id"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "quick_order_items_product_id_fkey"
      columns: ["product_id"]
isOneToOne: true
      referencedRelation: "products"
      referencedColumns: ["id"]
    }
                  ]
                },"reopen_watchers": {
                  Row: {
                    "created_at": string,"customer_id": number,"notified_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"customer_id": number,"notified_at"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"customer_id"?: number,"notified_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "reopen_watchers_customer_id_fkey"
      columns: ["customer_id"]
isOneToOne: true
      referencedRelation: "customers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reopen_watchers_customer_id_fkey"
      columns: ["customer_id"]
isOneToOne: true
      referencedRelation: "v_customer_summary"
      referencedColumns: ["customer_id"]
    }
                  ]
                },"shop_settings": {
                  Row: {
                    "description": string | null,"key": string,"updated_at": string,"value": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "description"?: string | null,"key": string,"updated_at"?: string,"value": NonNullable<Json>
                  }
                  Update: {
                    "description"?: string | null,"key"?: string,"updated_at"?: string,"value"?: NonNullable<Json>
                  }
                  Relationships: [
                    
                  ]
                },"tables": {
                  Row: {
                    "code": string,"id": number,"is_active": boolean,"label": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"id"?: never,"is_active"?: boolean,"label"?: string | null
                  }
                  Update: {
                    "code"?: string,"id"?: never,"is_active"?: boolean,"label"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"variant_choices": {
                  Row: {
                    "group_id": number,"id": number,"is_available": boolean,"is_default": boolean,"name": string,"price_delta": number,"sort_order": number
                  }
                  ComputedFields: never
                  Insert: {
                    "group_id": number,"id"?: never,"is_available"?: boolean,"is_default"?: boolean,"name": string,"price_delta"?: number,"sort_order"?: number
                  }
                  Update: {
                    "group_id"?: number,"id"?: never,"is_available"?: boolean,"is_default"?: boolean,"name"?: string,"price_delta"?: number,"sort_order"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "variant_choices_group_id_fkey"
      columns: ["group_id"]
isOneToOne: false
      referencedRelation: "variant_groups"
      referencedColumns: ["id"]
    }
                  ]
                },"variant_groups": {
                  Row: {
                    "category_id": number | null,"id": number,"max_select": number,"min_select": number,"name": string,"product_id": number | null,"sort_order": number
                  }
                  ComputedFields: never
                  Insert: {
                    "category_id"?: number | null,"id"?: never,"max_select"?: number,"min_select"?: number,"name": string,"product_id"?: number | null,"sort_order"?: number
                  }
                  Update: {
                    "category_id"?: number | null,"id"?: never,"max_select"?: number,"min_select"?: number,"name"?: string,"product_id"?: number | null,"sort_order"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "variant_groups_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "variant_groups_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    }
                  ]
                },"variant_template_choices": {
                  Row: {
                    "id": number,"is_default": boolean,"name": string,"price_delta": number,"sort_order": number,"template_id": number
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: never,"is_default"?: boolean,"name": string,"price_delta"?: number,"sort_order"?: number,"template_id": number
                  }
                  Update: {
                    "id"?: never,"is_default"?: boolean,"name"?: string,"price_delta"?: number,"sort_order"?: number,"template_id"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "variant_template_choices_template_id_fkey"
      columns: ["template_id"]
isOneToOne: false
      referencedRelation: "variant_templates"
      referencedColumns: ["id"]
    }
                  ]
                },"variant_templates": {
                  Row: {
                    "group_name": string,"id": number,"max_select": number,"min_select": number,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "group_name": string,"id"?: never,"max_select"?: number,"min_select"?: number,"name": string
                  }
                  Update: {
                    "group_name"?: string,"id"?: never,"max_select"?: number,"min_select"?: number,"name"?: string
                  }
                  Relationships: [
                    
                  ]
                }
          }
          Views: {
            "v_batchable_items": {
                  Row: {
                    "earliest_due": string | null,"note": string | null,"order_codes": (string)[] | null,"order_count": number | null,"product_id": number | null,"product_name": string,"selection_key": string,"total_qty": number | null
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "order_items_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    }
                  ]
                },"v_customer_summary": {
                  Row: {
                    "account_status": Database["public"]['Enums']["account_status"],"completed_orders": number | null,"customer_id": number,"display_name": string | null,"facebook_name": string | null,"first_order_at": string | null,"last_message_at": string | null,"last_order_at": string | null,"phone": string | null,"total_spent": number | null
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"v_prep_board": {
                  Row: {
                    "choices": string | null,"estimated_ready_at": string | null,"note": string | null,"order_code": string,"order_created_at": string,"order_id": number,"order_item_id": number,"parent_item_id": number | null,"product_name": string,"quantity": number,"selection_key": string,"toppings": Json | null
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "order_items_parent_item_id_fkey"
      columns: ["parent_item_id"]
isOneToOne: false
      referencedRelation: "order_items"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_items_parent_item_id_fkey"
      columns: ["parent_item_id"]
isOneToOne: false
      referencedRelation: "v_prep_board"
      referencedColumns: ["order_item_id"]
    }
                  ]
                },"v_public_settings": {
                  Row: {
                    "key": string,"value": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                           "key"?: string | null,"value"?: Json | null
                         }
                        Update: {
                           "key"?: string | null,"value"?: Json | null
                         }
                        Relationships: [
                    
                  ]
                }
          }
          Functions: {
            "admin_add_eta":
{ Args: { "p_minutes": number,"p_order_id": number }; Returns: undefined
                           },
"admin_approve_request":
{ Args: { "p_order_id": number }; Returns: undefined
                           },
"admin_cancel_order":
{ Args: { "p_order_id": number,"p_reason": string }; Returns: undefined
                           },
"admin_complete_order":
{ Args: { "p_order_id": number,"p_paid"?: boolean }; Returns: undefined
                           },
"admin_confirm_payment":
{ Args: { "p_order_id": number }; Returns: undefined
                           },
"admin_create_order":
{ Args: { "p_adjustments": Json,"p_complete"?: boolean,"p_contact_name"?: string,"p_idempotency_key"?: string,"p_items": Json,"p_note"?: string,"p_paid"?: boolean,"p_payment_method"?: Database["public"]['Enums']["payment_method"] }; Returns: {
              "code": string,"order_id": number,"public_id": string,"status": Database["public"]['Enums']["order_status"],"total": number
            }[]
                           } |
{ Args: { "p_adjustment_amount"?: number,"p_adjustment_note"?: string,"p_complete"?: boolean,"p_contact_name"?: string,"p_idempotency_key"?: string,"p_items": Json,"p_note"?: string,"p_paid"?: boolean,"p_payment_method"?: Database["public"]['Enums']["payment_method"] }; Returns: {
              "code": string,"order_id": number,"public_id": string,"status": Database["public"]['Enums']["order_status"],"total": number
            }[]
                           },
"admin_create_shop_qr":
{ Args: Record<PropertyKey, never>; Returns: {
              "created_at": string,"id": number,"token": string
            }[]
                           },
"admin_mark_conversation_read":
{ Args: { "p_conversation_id": number }; Returns: undefined
                           },
"admin_mark_messenger_handoff":
{ Args: { "p_order_id": number }; Returns: undefined
                           },
"admin_mark_order_printed":
{ Args: { "p_order_id": number }; Returns: string
                           },
"admin_mark_ready":
{ Args: { "p_order_id": number }; Returns: undefined
                           },
"admin_mark_refunded":
{ Args: { "p_order_id": number }; Returns: undefined
                           },
"admin_propose_adjustment":
{ Args: { "p_adjustment_amount"?: number,"p_delivery_fee"?: number,"p_note"?: string,"p_order_id": number }; Returns: undefined
                           },
"admin_reject_request":
{ Args: { "p_order_id": number,"p_reason": string }; Returns: undefined
                           },
"admin_reply":
{ Args: { "p_body": string,"p_conversation_id": number,"p_is_good_example"?: boolean,"p_order_id"?: number,"p_product_id"?: number }; Returns: number
                           },
"admin_resolve_cancel_request":
{ Args: { "p_accept": boolean,"p_note"?: string,"p_order_id": number }; Returns: undefined
                           },
"admin_set_accepting_orders":
{ Args: { "p_accepting": boolean,"p_until"?: string }; Returns: undefined
                           },
"admin_set_customer_status":
{ Args: { "p_customer_id": number,"p_note"?: string,"p_status": Database["public"]['Enums']["account_status"] }; Returns: undefined
                           },
"admin_set_item_made":
{ Args: { "p_item_id": number,"p_made"?: boolean }; Returns: undefined
                           },
"calc_distance_km":
{ Args: { "lat1": number,"lat2": number,"lng1": number,"lng2": number }; Returns: number
                           },
"current_customer_id":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"customer_claim_payment":
{ Args: { "p_order_id": number }; Returns: undefined
                           },
"customer_request_cancel":
{ Args: { "p_order_id": number,"p_reason": string }; Returns: undefined
                           },
"customer_respond_proposal":
{ Args: { "p_accept": boolean,"p_note"?: string,"p_order_id": number }; Returns: undefined
                           },
"customer_send_message":
{ Args: { "p_body": string,"p_conversation_id": number,"p_order_id"?: number }; Returns: number
                           },
"delete_admin_push_subscription":
{ Args: { "p_endpoint": string }; Returns: undefined
                           },
"delete_guest_push_subscription":
{ Args: { "p_endpoint": string,"p_guest_token": string }; Returns: undefined
                           },
"delete_push_subscription":
{ Args: { "p_endpoint": string }; Returns: undefined
                           },
"format_vnd":
{ Args: { "p_amount": number }; Returns: string
                           },
"get_order_by_public_id":
{ Args: { "p_public_id": string }; Returns: Json
                           },
"guest_attach_order_token":
{ Args: { "p_guest_token": string,"p_public_id": string }; Returns: undefined
                           },
"guest_ensure_conversation":
{ Args: { "p_guest_token": string }; Returns: number
                           },
"guest_fetch_messages":
{ Args: { "p_guest_token": string }; Returns: {
              "attachments": Json | null,
"body": string,
"bot_meta": Json | null,
"conversation_id": number,
"created_at": string,
"expires_at": string | null,
"id": number,
"intent": string | null,
"is_good_example": boolean,
"kind": string,
"proposal_id": number | null,
"reply_to_id": number | null,
"sender": Database["public"]['Enums']["sender_type"]
            }[]
                          SetofOptions: {
        from: "*"
        to: "messages"
        isOneToOne: false
        isSetofReturn: true
      } },
"guest_send_message":
{ Args: { "p_body": string,"p_guest_token": string }; Returns: undefined
                           },
"is_admin":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"is_admin_push_subscribed":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"is_open_at":
{ Args: { "ts": string }; Returns: boolean
                           },
"job_expire_requests":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"job_keepalive":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"job_purge_guest_chat":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"job_reopen_after_pause":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"job_reset_sold_out":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"next_order_code":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"place_order":
{ Args: { "p_address_id"?: number,"p_contact_name"?: string,"p_contact_phone"?: string,"p_delivery_address"?: string,"p_delivery_lat"?: number,"p_delivery_lng"?: number,"p_delivery_recipient_name"?: string,"p_delivery_recipient_phone"?: string,"p_expected_total"?: number,"p_idempotency_key"?: string,"p_items": Json,"p_note"?: string,"p_payment_method"?: Database["public"]['Enums']["payment_method"],"p_scheduled_for"?: string,"p_type": Database["public"]['Enums']["order_type"] }; Returns: Database["public"]['CompositeTypes']["place_order_result"]
                          SetofOptions: {
        from: "*"
        to: "place_order_result"
        isOneToOne: true
        isSetofReturn: false
      } },
"reset_sold_out":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"send_admin_push":
{ Args: { "p_body": string,"p_tag"?: string,"p_title": string,"p_url"?: string }; Returns: undefined
                           },
"send_guest_order_push":
{ Args: { "p_body": string,"p_guest_token": string,"p_order_id": number,"p_type": string }; Returns: undefined
                           },
"send_guest_push":
{ Args: { "p_body": string,"p_guest_token": string,"p_tag"?: string,"p_title": string,"p_type"?: string,"p_url"?: string }; Returns: undefined
                           },
"shop_qr_is_active":
{ Args: { "p_token": string }; Returns: boolean
                           },
"slot_load":
{ Args: { "p_from": string,"p_to": string }; Returns: number
                           },
"upsert_admin_push_subscription":
{ Args: { "p_auth": string,"p_endpoint": string,"p_p256dh": string,"p_user_agent": string }; Returns: undefined
                           },
"upsert_guest_push_subscription":
{ Args: { "p_auth": string,"p_endpoint": string,"p_guest_token": string,"p_p256dh": string,"p_user_agent"?: string }; Returns: undefined
                           },
"upsert_push_subscription":
{ Args: { "p_auth": string,"p_endpoint": string,"p_p256dh": string,"p_user_agent"?: string }; Returns: undefined
                           },
"validate_cart":
{ Args: { "p_items": Json }; Returns: {
              "available": boolean,"changed": boolean,"line_index": number,"price": number
            }[]
                           }
          }
          Enums: {
            "account_status": "unverified"|"verified"|"disputed","category_kind": "normal"|"topping","conv_status": "open"|"needs_human"|"resolved","delivery_fee_mode": "free"|"charged"|"admin_quoted"|"third_party","order_status": "request"|"new"|"completed"|"cancelled","order_type": "dine_in"|"pickup_now"|"pickup_scheduled"|"delivery","payment_method": "cash"|"momo"|"transfer","payment_status": "unpaid"|"claimed"|"paid"|"refunded","sender_type": "customer"|"staff"|"bot"|"system"
          }
          CompositeTypes: {
            "place_order_result": {
                        "order_id": number | null,"public_id": string | null,"code": string | null,"status": Database["public"]['Enums']["order_status"] | null,"total": number | null,"estimated_ready_at": string | null,"request_reasons": (string)[] | null
                      }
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
            "account_status": ["unverified", "verified", "disputed"],"category_kind": ["normal", "topping"],"conv_status": ["open", "needs_human", "resolved"],"delivery_fee_mode": ["free", "charged", "admin_quoted", "third_party"],"order_status": ["request", "new", "completed", "cancelled"],"order_type": ["dine_in", "pickup_now", "pickup_scheduled", "delivery"],"payment_method": ["cash", "momo", "transfer"],"payment_status": ["unpaid", "claimed", "paid", "refunded"],"sender_type": ["customer", "staff", "bot", "system"]
          }
        }
} as const
