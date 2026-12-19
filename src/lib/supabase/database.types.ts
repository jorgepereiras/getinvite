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
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      check_ins: {
        Row: {
          client_submission_id: string
          created_at: string
          created_by: string | null
          event_id: string
          group_id: string
          id: string
          method: string
          people: number
          voided_at: string | null
          voided_by: string | null
        }
        Insert: {
          client_submission_id: string
          created_at?: string
          created_by?: string | null
          event_id: string
          group_id: string
          id?: string
          method: string
          people: number
          voided_at?: string | null
          voided_by?: string | null
        }
        Update: {
          client_submission_id?: string
          created_at?: string
          created_by?: string | null
          event_id?: string
          group_id?: string
          id?: string
          method?: string
          people?: number
          voided_at?: string | null
          voided_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "check_ins_group_fkey"
            columns: ["group_id", "event_id"]
            isOneToOne: false
            referencedRelation: "guest_groups"
            referencedColumns: ["id", "event_id"]
          },
        ]
      }
      event_enablements: {
        Row: {
          created_at: string
          enabled_until: string | null
          event_id: string
          is_enabled: boolean
          reference: string | null
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          created_at?: string
          enabled_until?: string | null
          event_id: string
          is_enabled?: boolean
          reference?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          enabled_until?: string | null
          event_id?: string
          is_enabled?: boolean
          reference?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "event_enablements_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: true
            referencedRelation: "event_stats"
            referencedColumns: ["event_id"]
          },
          {
            foreignKeyName: "event_enablements_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: true
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      event_locations: {
        Row: {
          address: string
          created_at: string
          created_by: string | null
          directions: string | null
          event_id: string
          id: string
          kind: string | null
          maps_url: string | null
          media_id: string | null
          name: string
          sort_order: number
          updated_at: string
          updated_by: string | null
          waze_url: string | null
        }
        Insert: {
          address: string
          created_at?: string
          created_by?: string | null
          directions?: string | null
          event_id: string
          id?: string
          kind?: string | null
          maps_url?: string | null
          media_id?: string | null
          name: string
          sort_order?: number
          updated_at?: string
          updated_by?: string | null
          waze_url?: string | null
        }
        Update: {
          address?: string
          created_at?: string
          created_by?: string | null
          directions?: string | null
          event_id?: string
          id?: string
          kind?: string | null
          maps_url?: string | null
          media_id?: string | null
          name?: string
          sort_order?: number
          updated_at?: string
          updated_by?: string | null
          waze_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "event_locations_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "event_stats"
            referencedColumns: ["event_id"]
          },
          {
            foreignKeyName: "event_locations_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      event_lodgings: {
        Row: {
          address: string | null
          booking_url: string | null
          created_at: string
          created_by: string | null
          discount_code: string | null
          distance_note: string | null
          event_id: string
          id: string
          name: string
          phone: string | null
          price_note: string | null
          sort_order: number
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          address?: string | null
          booking_url?: string | null
          created_at?: string
          created_by?: string | null
          discount_code?: string | null
          distance_note?: string | null
          event_id: string
          id?: string
          name: string
          phone?: string | null
          price_note?: string | null
          sort_order?: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          address?: string | null
          booking_url?: string | null
          created_at?: string
          created_by?: string | null
          discount_code?: string | null
          distance_note?: string | null
          event_id?: string
          id?: string
          name?: string
          phone?: string | null
          price_note?: string | null
          sort_order?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "event_lodgings_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      event_people: {
        Row: {
          created_at: string
          created_by: string | null
          event_id: string
          id: string
          media_id: string | null
          name: string
          phrase: string | null
          role: string | null
          sort_order: number
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          event_id: string
          id?: string
          media_id?: string | null
          name: string
          phrase?: string | null
          role?: string | null
          sort_order?: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          event_id?: string
          id?: string
          media_id?: string | null
          name?: string
          phrase?: string | null
          role?: string | null
          sort_order?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "event_people_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      event_section_media: {
        Row: {
          created_at: string
          event_id: string
          media_id: string
          position: number
          section_id: string
          slot: string
        }
        Insert: {
          created_at?: string
          event_id: string
          media_id: string
          position: number
          section_id: string
          slot: string
        }
        Update: {
          created_at?: string
          event_id?: string
          media_id?: string
          position?: number
          section_id?: string
          slot?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_section_media_media_fkey"
            columns: ["media_id", "event_id"]
            isOneToOne: false
            referencedRelation: "event_media"
            referencedColumns: ["id", "event_id"]
          },
          {
            foreignKeyName: "event_section_media_section_fkey"
            columns: ["section_id", "event_id"]
            isOneToOne: false
            referencedRelation: "event_sections"
            referencedColumns: ["id", "event_id"]
          },
        ]
      }
      event_media: {
        Row: {
          alt_text: string | null
          bytes: number
          created_at: string
          created_by: string | null
          event_id: string
          gallery_position: number | null
          height: number
          id: string
          path_large: string
          path_small: string
          updated_at: string
          updated_by: string | null
          width: number
        }
        Insert: {
          alt_text?: string | null
          bytes: number
          created_at?: string
          created_by?: string | null
          event_id: string
          gallery_position?: number | null
          height: number
          id?: string
          path_large: string
          path_small: string
          updated_at?: string
          updated_by?: string | null
          width: number
        }
        Update: {
          alt_text?: string | null
          bytes?: number
          created_at?: string
          created_by?: string | null
          event_id?: string
          gallery_position?: number | null
          height?: number
          id?: string
          path_large?: string
          path_small?: string
          updated_at?: string
          updated_by?: string | null
          width?: number
        }
        Relationships: [
          {
            foreignKeyName: "event_media_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "event_stats"
            referencedColumns: ["event_id"]
          },
          {
            foreignKeyName: "event_media_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      event_publications: {
        Row: {
          event_id: string
          payload: Json
          published_at: string
          published_by: string | null
        }
        Insert: {
          event_id: string
          payload: Json
          published_at?: string
          published_by?: string | null
        }
        Update: {
          event_id?: string
          payload?: Json
          published_at?: string
          published_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "event_publications_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: true
            referencedRelation: "event_stats"
            referencedColumns: ["event_id"]
          },
          {
            foreignKeyName: "event_publications_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: true
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      event_schedule_items: {
        Row: {
          created_at: string
          created_by: string | null
          description: string | null
          event_id: string
          id: string
          location_id: string | null
          sort_order: number
          starts_at_local: string
          title: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          event_id: string
          id?: string
          location_id?: string | null
          sort_order?: number
          starts_at_local: string
          title: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          event_id?: string
          id?: string
          location_id?: string | null
          sort_order?: number
          starts_at_local?: string
          title?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "event_schedule_items_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "event_stats"
            referencedColumns: ["event_id"]
          },
          {
            foreignKeyName: "event_schedule_items_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_schedule_items_location_fkey"
            columns: ["location_id", "event_id"]
            isOneToOne: false
            referencedRelation: "event_locations"
            referencedColumns: ["id", "event_id"]
          },
        ]
      }
      event_sections: {
        Row: {
          content: Json
          created_at: string
          event_id: string
          id: string
          is_visible: boolean
          schema_version: number
          sort_order: number
          type: Database["public"]["Enums"]["section_type"]
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          content?: Json
          created_at?: string
          event_id: string
          id?: string
          is_visible: boolean
          schema_version?: number
          sort_order: number
          type: Database["public"]["Enums"]["section_type"]
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          content?: Json
          created_at?: string
          event_id?: string
          id?: string
          is_visible?: boolean
          schema_version?: number
          sort_order?: number
          type?: Database["public"]["Enums"]["section_type"]
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "event_sections_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "event_stats"
            referencedColumns: ["event_id"]
          },
          {
            foreignKeyName: "event_sections_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      event_subscription_history: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          enabled_until: string | null
          event_id: string
          id: number
          notes: string | null
          reference: string | null
        }
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          enabled_until?: string | null
          event_id: string
          id?: never
          notes?: string | null
          reference?: string | null
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          enabled_until?: string | null
          event_id?: string
          id?: never
          notes?: string | null
          reference?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "event_subscription_history_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "event_stats"
            referencedColumns: ["event_id"]
          },
          {
            foreignKeyName: "event_subscription_history_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      events: {
        Row: {
          archived_at: string | null
          change_notice: string | null
          change_notice_at: string | null
          change_template: string | null
          cover_media_id: string | null
          created_at: string
          created_by: string | null
          deleted_at: string | null
          description: string | null
          id: string
          name: string
          open_rsvp_enabled: boolean
          open_rsvp_max_attendees: number
          organization_id: string
          published_at: string | null
          reminder_template: string | null
          rsvp_ask_dietary: boolean
          rsvp_ask_message: boolean
          rsvp_deadline: string | null
          rsvp_deadline_local: string | null
          slug: string
          starts_at: string
          starts_at_local: string
          status: Database["public"]["Enums"]["event_status"]
          template_id: string | null
          theme: Json
          timezone: string
          type: Database["public"]["Enums"]["event_type"]
          updated_at: string
          updated_by: string | null
          version: number
          whatsapp_template: string | null
        }
        Insert: {
          archived_at?: string | null
          change_notice?: string | null
          change_notice_at?: string | null
          change_template?: string | null
          cover_media_id?: string | null
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          description?: string | null
          id?: string
          name: string
          open_rsvp_enabled?: boolean
          open_rsvp_max_attendees?: number
          organization_id: string
          published_at?: string | null
          reminder_template?: string | null
          rsvp_ask_dietary?: boolean
          rsvp_ask_message?: boolean
          rsvp_deadline?: string | null
          rsvp_deadline_local?: string | null
          slug: string
          starts_at?: string
          starts_at_local: string
          status?: Database["public"]["Enums"]["event_status"]
          template_id?: string | null
          theme?: Json
          timezone: string
          type: Database["public"]["Enums"]["event_type"]
          updated_at?: string
          updated_by?: string | null
          version?: number
          whatsapp_template?: string | null
        }
        Update: {
          archived_at?: string | null
          change_notice?: string | null
          change_notice_at?: string | null
          change_template?: string | null
          cover_media_id?: string | null
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          description?: string | null
          id?: string
          name?: string
          open_rsvp_enabled?: boolean
          open_rsvp_max_attendees?: number
          organization_id?: string
          published_at?: string | null
          reminder_template?: string | null
          rsvp_ask_dietary?: boolean
          rsvp_ask_message?: boolean
          rsvp_deadline?: string | null
          rsvp_deadline_local?: string | null
          slug?: string
          starts_at?: string
          starts_at_local?: string
          status?: Database["public"]["Enums"]["event_status"]
          template_id?: string | null
          theme?: Json
          timezone?: string
          type?: Database["public"]["Enums"]["event_type"]
          updated_at?: string
          updated_by?: string | null
          version?: number
          whatsapp_template?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "events_cover_media_id_fkey"
            columns: ["cover_media_id"]
            isOneToOne: false
            referencedRelation: "event_media"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "events_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "events_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "templates"
            referencedColumns: ["id"]
          },
        ]
      }
      gift_bank_accounts: {
        Row: {
          account_number: string | null
          bank_name: string
          clabe: string | null
          created_at: string
          created_by: string | null
          event_id: string
          holder_name: string
          id: string
          notes: string | null
          sort_order: number
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          account_number?: string | null
          bank_name: string
          clabe?: string | null
          created_at?: string
          created_by?: string | null
          event_id: string
          holder_name: string
          id?: string
          notes?: string | null
          sort_order?: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          account_number?: string | null
          bank_name?: string
          clabe?: string | null
          created_at?: string
          created_by?: string | null
          event_id?: string
          holder_name?: string
          id?: string
          notes?: string | null
          sort_order?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "gift_bank_accounts_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "event_stats"
            referencedColumns: ["event_id"]
          },
          {
            foreignKeyName: "gift_bank_accounts_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      gift_registries: {
        Row: {
          created_at: string
          created_by: string | null
          event_id: string
          id: string
          name: string
          sort_order: number
          updated_at: string
          updated_by: string | null
          url: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          event_id: string
          id?: string
          name: string
          sort_order?: number
          updated_at?: string
          updated_by?: string | null
          url: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          event_id?: string
          id?: string
          name?: string
          sort_order?: number
          updated_at?: string
          updated_by?: string | null
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "gift_registries_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "event_stats"
            referencedColumns: ["event_id"]
          },
          {
            foreignKeyName: "gift_registries_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      guest_groups: {
        Row: {
          access_token: string
          created_at: string
          created_by: string | null
          event_id: string
          first_opened_at: string | null
          id: string
          internal_notes: string | null
          label: string | null
          last_opened_at: string | null
          name: string
          open_count: number
          pass_token: string
          passes: number
          phone_e164: string | null
          change_notified_at: string | null
          reminded_at: string | null
          sent_at: string | null
          source: Database["public"]["Enums"]["group_source"]
          token_rotated_at: string | null
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          access_token?: string
          created_at?: string
          created_by?: string | null
          event_id: string
          first_opened_at?: string | null
          id?: string
          internal_notes?: string | null
          label?: string | null
          last_opened_at?: string | null
          name: string
          open_count?: number
          pass_token?: string
          passes: number
          phone_e164?: string | null
          change_notified_at?: string | null
          reminded_at?: string | null
          sent_at?: string | null
          source?: Database["public"]["Enums"]["group_source"]
          token_rotated_at?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          access_token?: string
          created_at?: string
          created_by?: string | null
          event_id?: string
          first_opened_at?: string | null
          id?: string
          internal_notes?: string | null
          label?: string | null
          last_opened_at?: string | null
          name?: string
          open_count?: number
          pass_token?: string
          passes?: number
          phone_e164?: string | null
          change_notified_at?: string | null
          reminded_at?: string | null
          sent_at?: string | null
          source?: Database["public"]["Enums"]["group_source"]
          token_rotated_at?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "guest_groups_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "event_stats"
            referencedColumns: ["event_id"]
          },
          {
            foreignKeyName: "guest_groups_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      guests: {
        Row: {
          created_at: string
          created_by: string | null
          dietary_notes: string | null
          event_id: string
          full_name: string
          group_id: string
          id: string
          is_child: boolean
          is_primary: boolean
          kind: Database["public"]["Enums"]["guest_kind"]
          responded_at: string | null
          response_source: Database["public"]["Enums"]["rsvp_source"] | null
          rsvp_status: Database["public"]["Enums"]["rsvp_status"]
          sort_order: number
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          dietary_notes?: string | null
          event_id: string
          full_name: string
          group_id: string
          id?: string
          is_child?: boolean
          is_primary?: boolean
          kind?: Database["public"]["Enums"]["guest_kind"]
          responded_at?: string | null
          response_source?: Database["public"]["Enums"]["rsvp_source"] | null
          rsvp_status?: Database["public"]["Enums"]["rsvp_status"]
          sort_order?: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          dietary_notes?: string | null
          event_id?: string
          full_name?: string
          group_id?: string
          id?: string
          is_child?: boolean
          is_primary?: boolean
          kind?: Database["public"]["Enums"]["guest_kind"]
          responded_at?: string | null
          response_source?: Database["public"]["Enums"]["rsvp_source"] | null
          rsvp_status?: Database["public"]["Enums"]["rsvp_status"]
          sort_order?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "guests_group_fkey"
            columns: ["group_id", "event_id"]
            isOneToOne: false
            referencedRelation: "guest_group_summary"
            referencedColumns: ["id", "event_id"]
          },
          {
            foreignKeyName: "guests_group_fkey"
            columns: ["group_id", "event_id"]
            isOneToOne: false
            referencedRelation: "guest_groups"
            referencedColumns: ["id", "event_id"]
          },
        ]
      }
      open_rsvp_submissions: {
        Row: {
          attendees: number
          attending: boolean
          client_submission_id: string | null
          companion_names: string[]
          created_at: string
          event_id: string
          full_name: string
          id: string
          message: string | null
          phone_e164: string | null
          resulting_group_id: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: Database["public"]["Enums"]["open_rsvp_status"]
          updated_at: string
        }
        Insert: {
          attendees: number
          attending: boolean
          client_submission_id?: string | null
          companion_names?: string[]
          created_at?: string
          event_id: string
          full_name: string
          id?: string
          message?: string | null
          phone_e164?: string | null
          resulting_group_id?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["open_rsvp_status"]
          updated_at?: string
        }
        Update: {
          attendees?: number
          attending?: boolean
          client_submission_id?: string | null
          companion_names?: string[]
          created_at?: string
          event_id?: string
          full_name?: string
          id?: string
          message?: string | null
          phone_e164?: string | null
          resulting_group_id?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["open_rsvp_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "open_rsvp_submissions_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "event_stats"
            referencedColumns: ["event_id"]
          },
          {
            foreignKeyName: "open_rsvp_submissions_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "open_rsvp_submissions_resulting_group_id_fkey"
            columns: ["resulting_group_id"]
            isOneToOne: false
            referencedRelation: "guest_group_summary"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "open_rsvp_submissions_resulting_group_id_fkey"
            columns: ["resulting_group_id"]
            isOneToOne: false
            referencedRelation: "guest_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      organization_invitations: {
        Row: {
          accepted_at: string | null
          accepted_by: string | null
          created_at: string
          created_by: string | null
          email: string
          expires_at: string
          id: string
          organization_id: string
          role: Database["public"]["Enums"]["org_role"]
          status: Database["public"]["Enums"]["member_invitation_status"]
          token_hash: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          accepted_at?: string | null
          accepted_by?: string | null
          created_at?: string
          created_by?: string | null
          email: string
          expires_at?: string
          id?: string
          organization_id: string
          role: Database["public"]["Enums"]["org_role"]
          status?: Database["public"]["Enums"]["member_invitation_status"]
          token_hash: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          accepted_at?: string | null
          accepted_by?: string | null
          created_at?: string
          created_by?: string | null
          email?: string
          expires_at?: string
          id?: string
          organization_id?: string
          role?: Database["public"]["Enums"]["org_role"]
          status?: Database["public"]["Enums"]["member_invitation_status"]
          token_hash?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "organization_invitations_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      organization_members: {
        Row: {
          created_at: string
          invited_by: string | null
          organization_id: string
          role: Database["public"]["Enums"]["org_role"]
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          invited_by?: string | null
          organization_id: string
          role: Database["public"]["Enums"]["org_role"]
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          invited_by?: string | null
          organization_id?: string
          role?: Database["public"]["Enums"]["org_role"]
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "organization_members_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "organization_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      organizations: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          is_personal: boolean
          name: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          is_personal?: boolean
          name: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          is_personal?: boolean
          name?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      platform_audit_log: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          details: Json
          entity: string | null
          entity_id: string | null
          id: number
          organization_id: string | null
        }
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          details?: Json
          entity?: string | null
          entity_id?: string | null
          id?: never
          organization_id?: string | null
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          details?: Json
          entity?: string | null
          entity_id?: string | null
          id?: never
          organization_id?: string | null
        }
        Relationships: []
      }
      platform_operators: {
        Row: {
          created_at: string
          note: string | null
          user_id: string
        }
        Insert: {
          created_at?: string
          note?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          note?: string | null
          user_id?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          created_at: string
          email: string
          full_name: string
          id: string
          last_organization_id: string | null
          must_change_password: boolean
          updated_at: string
        }
        Insert: {
          created_at?: string
          email: string
          full_name: string
          id: string
          last_organization_id?: string | null
          must_change_password?: boolean
          updated_at?: string
        }
        Update: {
          created_at?: string
          email?: string
          full_name?: string
          id?: string
          last_organization_id?: string | null
          must_change_password?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_last_organization_id_fkey"
            columns: ["last_organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      rate_limit_buckets: {
        Row: {
          hits: number
          key: string
          window_start: string
        }
        Insert: {
          hits?: number
          key: string
          window_start: string
        }
        Update: {
          hits?: number
          key?: string
          window_start?: string
        }
        Relationships: []
      }
      rsvp_responses: {
        Row: {
          attending_count: number
          client_submission_id: string | null
          created_at: string
          declined_count: number
          event_id: string
          group_id: string
          id: string
          message: string | null
          snapshot: Json
          source: Database["public"]["Enums"]["rsvp_source"]
          submitted_by: string | null
        }
        Insert: {
          attending_count: number
          client_submission_id?: string | null
          created_at?: string
          declined_count: number
          event_id: string
          group_id: string
          id?: string
          message?: string | null
          snapshot: Json
          source: Database["public"]["Enums"]["rsvp_source"]
          submitted_by?: string | null
        }
        Update: {
          attending_count?: number
          client_submission_id?: string | null
          created_at?: string
          declined_count?: number
          event_id?: string
          group_id?: string
          id?: string
          message?: string | null
          snapshot?: Json
          source?: Database["public"]["Enums"]["rsvp_source"]
          submitted_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "rsvp_responses_group_fkey"
            columns: ["group_id", "event_id"]
            isOneToOne: false
            referencedRelation: "guest_group_summary"
            referencedColumns: ["id", "event_id"]
          },
          {
            foreignKeyName: "rsvp_responses_group_fkey"
            columns: ["group_id", "event_id"]
            isOneToOne: false
            referencedRelation: "guest_groups"
            referencedColumns: ["id", "event_id"]
          },
        ]
      }
      templates: {
        Row: {
          created_at: string
          event_types: Database["public"]["Enums"]["event_type"][]
          id: string
          name: string
          sort_order: number
          status: Database["public"]["Enums"]["template_status"]
          updated_at: string
        }
        Insert: {
          created_at?: string
          event_types: Database["public"]["Enums"]["event_type"][]
          id: string
          name: string
          sort_order?: number
          status?: Database["public"]["Enums"]["template_status"]
          updated_at?: string
        }
        Update: {
          created_at?: string
          event_types?: Database["public"]["Enums"]["event_type"][]
          id?: string
          name?: string
          sort_order?: number
          status?: Database["public"]["Enums"]["template_status"]
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      event_stats: {
        Row: {
          children_attending: number | null
          event_id: string | null
          groups_no_response: number | null
          groups_opened: number | null
          groups_partial: number | null
          groups_responded: number | null
          groups_sent: number | null
          groups_total: number | null
          open_rsvp_pending: number | null
          passes_total: number | null
          people_attending: number | null
          people_declined: number | null
          people_pending: number | null
          unused_passes: number | null
        }
        Relationships: []
      }
      guest_group_summary: {
        Row: {
          attending_total: number | null
          children_attending: number | null
          companions: number | null
          created_at: string | null
          event_id: string | null
          first_opened_at: string | null
          id: string | null
          label: string | null
          last_opened_at: string | null
          last_response_at: string | null
          name: string | null
          named_attending: number | null
          named_count: number | null
          named_declined: number | null
          named_pending: number | null
          open_count: number | null
          passes: number | null
          phone_e164: string | null
          rsvp_state: string | null
          sent_at: string | null
          source: Database["public"]["Enums"]["group_source"] | null
        }
        Relationships: [
          {
            foreignKeyName: "guest_groups_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "event_stats"
            referencedColumns: ["event_id"]
          },
          {
            foreignKeyName: "guest_groups_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      admin_event_subscriptions: {
        Args: { p_organization_id: string }
        Returns: {
          enabled_until: string
          event_id: string
          history: Json
          is_enabled: boolean
          reference: string
        }[]
      }
      admin_overview: { Args: never; Returns: Json }
      admin_search_organizations: {
        Args: { p_limit?: number; p_query?: string }
        Returns: {
          created_at: string
          events_published: number
          events_total: number
          id: string
          members: number
          name: string
          owner_email: string
          owner_name: string
        }[]
      }
      admin_search_users: {
        Args: { p_limit?: number; p_query?: string }
        Returns: {
          banned: boolean
          created_at: string
          email: string
          full_name: string
          id: string
          is_admin: boolean
          last_sign_in_at: string
          organizations: Json
        }[]
      }
      admin_set_event_subscription: {
        Args: {
          p_active: boolean
          p_event_id: string
          p_notes?: string
          p_reference?: string
          p_until?: string
        }
        Returns: Json
      }
      check_rate_limit: {
        Args: { p_key: string; p_max: number; p_window_seconds: number }
        Returns: boolean
      }
      complete_password_change: { Args: never; Returns: undefined }
      create_initial_organization: { Args: { p_name: string }; Returns: string }
      get_group_invitation: { Args: { p_token: string }; Returns: Json }
      get_invitation_preview: { Args: { p_event_id: string }; Returns: Json }
      get_my_platform_role: { Args: never; Returns: Json }
      get_public_invitation: { Args: { p_slug: string }; Returns: Json }
      get_publication_state: { Args: { p_event_id: string }; Returns: Json }
      import_guest_groups: {
        Args: { p_event_id: string; p_groups: Json }
        Returns: Json
      }
      is_slug_available: { Args: { p_slug: string }; Returns: boolean }
      list_orphan_media: {
        Args: { p_min_age?: string }
        Returns: {
          created_at: string
          name: string
        }[]
      }
      log_platform_access: {
        Args: {
          p_action: string
          p_details?: Json
          p_entity?: string
          p_entity_id?: string
          p_organization_id?: string
        }
        Returns: undefined
      }
      move_guest: {
        Args: { p_guest_id: string; p_target_group_id: string }
        Returns: undefined
      }
      publish_invitation: { Args: { p_event_id: string }; Returns: string }
      purge_rate_limit_buckets: { Args: never; Returns: number }
      regenerate_group_token: { Args: { p_group_id: string }; Returns: string }
      register_invitation_open: {
        Args: { p_token: string }
        Returns: undefined
      }
      review_open_rsvp: {
        Args: {
          p_decision: string
          p_submission_id: string
          p_target_group_id?: string
        }
        Returns: Json
      }
      register_check_in: {
        Args: {
          p_event_id: string
          p_group_id: string
          p_method: string
          p_people: number
          p_submission: string
        }
        Returns: undefined
      }
      save_invitation_draft: {
        Args: {
          p_event_id: string
          p_expected_version: number
          p_sections: Json
          p_theme: Json
        }
        Returns: number
      }
      mark_group_message: {
        Args: { p_done: boolean; p_group_id: string; p_kind: string }
        Returns: undefined
      }
      void_check_in: { Args: { p_check_in_id: string }; Returns: undefined }
      set_change_notice: {
        Args: { p_event_id: string; p_restart: boolean; p_text: string | null }
        Returns: undefined
      }
      set_group_rsvp: {
        Args: { p_group_id: string; p_payload: Json }
        Returns: Json
      }
      set_primary_guest: {
        Args: { p_group_id: string; p_guest_id: string }
        Returns: undefined
      }
      set_people_order: {
        Args: { p_event_id: string; p_ids: string[] }
        Returns: undefined
      }
      set_section_media: {
        Args: { p_media_ids: string[]; p_section_id: string; p_slot: string }
        Returns: undefined
      }
      soft_delete_event: { Args: { p_event_id: string }; Returns: undefined }
      submit_group_rsvp: {
        Args: { p_payload: Json; p_submission_id: string; p_token: string }
        Returns: Json
      }
      submit_open_rsvp: {
        Args: { p_payload: Json; p_slug: string; p_submission_id: string }
        Returns: Json
      }
    }
    Enums: {
      event_status: "draft" | "published" | "paused" | "archived"
      event_type: "wedding" | "xv"
      group_source: "manual" | "csv_import" | "open_rsvp"
      guest_kind: "named" | "companion"
      member_invitation_status: "pending" | "accepted" | "revoked"
      open_rsvp_status: "pending_review" | "approved" | "rejected"
      org_role: "owner" | "editor" | "viewer"
      rsvp_source: "guest" | "organizer" | "open_rsvp"
      rsvp_status: "pending" | "attending" | "declined"
      section_type:
        | "hero"
        | "couple_or_host"
        | "intro"
        | "story"
        | "gallery"
        | "event_details"
        | "schedule"
        | "location"
        | "countdown"
        | "dress_code"
        | "gift_registry"
        | "rsvp"
        | "footer"
        | "important_people"
        | "lodging"
        | "quote"
        | "social"
        | "video"
      template_status: "active" | "retired"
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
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
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      event_status: ["draft", "published", "paused", "archived"],
      event_type: ["wedding", "xv"],
      group_source: ["manual", "csv_import", "open_rsvp"],
      guest_kind: ["named", "companion"],
      member_invitation_status: ["pending", "accepted", "revoked"],
      open_rsvp_status: ["pending_review", "approved", "rejected"],
      org_role: ["owner", "editor", "viewer"],
      rsvp_source: ["guest", "organizer", "open_rsvp"],
      rsvp_status: ["pending", "attending", "declined"],
      section_type: [
        "hero",
        "couple_or_host",
        "intro",
        "story",
        "gallery",
        "event_details",
        "schedule",
        "location",
        "countdown",
        "dress_code",
        "gift_registry",
        "rsvp",
        "footer",
        "important_people",
        "lodging",
        "quote",
        "social",
        "video",
      ],
      template_status: ["active", "retired"],
    },
  },
} as const
