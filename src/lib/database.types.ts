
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
            "area_neighbours": {
                  Row: {
                    "area_id": number,"neighbour_id": number
                  }
                  ComputedFields: never
                  Insert: {
                    "area_id": number,"neighbour_id": number
                  }
                  Update: {
                    "area_id"?: number,"neighbour_id"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "area_neighbours_area_id_fkey"
      columns: ["area_id"]
isOneToOne: false
      referencedRelation: "areas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "area_neighbours_neighbour_id_fkey"
      columns: ["neighbour_id"]
isOneToOne: false
      referencedRelation: "areas"
      referencedColumns: ["id"]
    }
                  ]
                },"areas": {
                  Row: {
                    "boundary": unknown,"centre": unknown,"created_at": string,"id": number,"kind": Database["public"]['Enums']["area_kind"],"name": string,"ons_code": string | null,"parent_id": number | null,"slug": string
                  }
                  ComputedFields: never
                  Insert: {
                    "boundary"?: unknown,"centre"?: unknown,"created_at"?: string,"id"?: never,"kind": Database["public"]['Enums']["area_kind"],"name": string,"ons_code"?: string | null,"parent_id"?: number | null,"slug": string
                  }
                  Update: {
                    "boundary"?: unknown,"centre"?: unknown,"created_at"?: string,"id"?: never,"kind"?: Database["public"]['Enums']["area_kind"],"name"?: string,"ons_code"?: string | null,"parent_id"?: number | null,"slug"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "areas_parent_id_fkey"
      columns: ["parent_id"]
isOneToOne: false
      referencedRelation: "areas"
      referencedColumns: ["id"]
    }
                  ]
                },"audit_log": {
                  Row: {
                    "action": string,"actor_id": string | null,"created_at": string,"id": number,"new_data": Json | null,"old_data": Json | null,"row_pk": string | null,"table_name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_id"?: string | null,"created_at"?: string,"id"?: never,"new_data"?: Json | null,"old_data"?: Json | null,"row_pk"?: string | null,"table_name": string
                  }
                  Update: {
                    "action"?: string,"actor_id"?: string | null,"created_at"?: string,"id"?: never,"new_data"?: Json | null,"old_data"?: Json | null,"row_pk"?: string | null,"table_name"?: string
                  }
                  Relationships: [
                    
                  ]
                },"badges": {
                  Row: {
                    "created_at": string,"description": string | null,"id": number,"image_path": string | null,"name": string,"slug": string,"tier": Database["public"]['Enums']["badge_tier"]
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"description"?: string | null,"id"?: never,"image_path"?: string | null,"name": string,"slug": string,"tier"?: Database["public"]['Enums']["badge_tier"]
                  }
                  Update: {
                    "created_at"?: string,"description"?: string | null,"id"?: never,"image_path"?: string | null,"name"?: string,"slug"?: string,"tier"?: Database["public"]['Enums']["badge_tier"]
                  }
                  Relationships: [
                    
                  ]
                },"blocks": {
                  Row: {
                    "blocked": string,"blocker": string,"created_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "blocked": string,"blocker": string,"created_at"?: string
                  }
                  Update: {
                    "blocked"?: string,"blocker"?: string,"created_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"character_backup_art": {
                  Row: {
                    "build": string | null,"created_at": string | null,"gender": string | null,"id": number | null,"item_id": number | null,"layer": string | null,"opacity": number | null,"part": string | null,"path": string | null,"tone": string | null,"variant": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "build"?: string | null,"created_at"?: string | null,"gender"?: string | null,"id"?: number | null,"item_id"?: number | null,"layer"?: string | null,"opacity"?: number | null,"part"?: string | null,"path"?: string | null,"tone"?: string | null,"variant"?: string | null
                  }
                  Update: {
                    "build"?: string | null,"created_at"?: string | null,"gender"?: string | null,"id"?: number | null,"item_id"?: number | null,"layer"?: string | null,"opacity"?: number | null,"part"?: string | null,"path"?: string | null,"tone"?: string | null,"variant"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"character_backup_items": {
                  Row: {
                    "active": boolean | null,"available_from": string | null,"available_until": string | null,"brand": string | null,"build": string | null,"created_at": string | null,"description": string | null,"gender": string | null,"id": number | null,"limited": boolean | null,"name": string | null,"price_coins": number | null,"rarity": string | null,"slot": string | null,"slug": string | null,"sort": number | null,"source": string | null,"stock": number | null,"updated_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean | null,"available_from"?: string | null,"available_until"?: string | null,"brand"?: string | null,"build"?: string | null,"created_at"?: string | null,"description"?: string | null,"gender"?: string | null,"id"?: number | null,"limited"?: boolean | null,"name"?: string | null,"price_coins"?: number | null,"rarity"?: string | null,"slot"?: string | null,"slug"?: string | null,"sort"?: number | null,"source"?: string | null,"stock"?: number | null,"updated_at"?: string | null
                  }
                  Update: {
                    "active"?: boolean | null,"available_from"?: string | null,"available_until"?: string | null,"brand"?: string | null,"build"?: string | null,"created_at"?: string | null,"description"?: string | null,"gender"?: string | null,"id"?: number | null,"limited"?: boolean | null,"name"?: string | null,"price_coins"?: number | null,"rarity"?: string | null,"slot"?: string | null,"slug"?: string | null,"sort"?: number | null,"source"?: string | null,"stock"?: number | null,"updated_at"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"character_backup_looks": {
                  Row: {
                    "avatar_path": string | null,"body_item_id": number | null,"expression": string | null,"eye_colour": string | null,"hair_colour": string | null,"head_path": string | null,"skin": string | null,"updated_at": string | null,"user_id": string | null,"worn": Json | null
                  }
                  ComputedFields: never
                  Insert: {
                    "avatar_path"?: string | null,"body_item_id"?: number | null,"expression"?: string | null,"eye_colour"?: string | null,"hair_colour"?: string | null,"head_path"?: string | null,"skin"?: string | null,"updated_at"?: string | null,"user_id"?: string | null,"worn"?: Json | null
                  }
                  Update: {
                    "avatar_path"?: string | null,"body_item_id"?: number | null,"expression"?: string | null,"eye_colour"?: string | null,"hair_colour"?: string | null,"head_path"?: string | null,"skin"?: string | null,"updated_at"?: string | null,"user_id"?: string | null,"worn"?: Json | null
                  }
                  Relationships: [
                    
                  ]
                },"character_backup_starter_looks": {
                  Row: {
                    "active": boolean | null,"id": number | null,"look": Json | null,"name": string | null,"sort": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean | null,"id"?: number | null,"look"?: Json | null,"name"?: string | null,"sort"?: number | null
                  }
                  Update: {
                    "active"?: boolean | null,"id"?: number | null,"look"?: Json | null,"name"?: string | null,"sort"?: number | null
                  }
                  Relationships: [
                    
                  ]
                },"character_colours": {
                  Row: {
                    "active": boolean,"code": string,"hex": string,"id": number,"kind": string,"name": string,"sort": number
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"code": string,"hex": string,"id"?: never,"kind": string,"name": string,"sort"?: number
                  }
                  Update: {
                    "active"?: boolean,"code"?: string,"hex"?: string,"id"?: never,"kind"?: string,"name"?: string,"sort"?: number
                  }
                  Relationships: [
                    
                  ]
                },"club_areas": {
                  Row: {
                    "area_id": number,"club_id": number
                  }
                  ComputedFields: never
                  Insert: {
                    "area_id": number,"club_id": number
                  }
                  Update: {
                    "area_id"?: number,"club_id"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "club_areas_area_id_fkey"
      columns: ["area_id"]
isOneToOne: false
      referencedRelation: "areas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "club_areas_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "club_map_pins"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "club_areas_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "clubs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "club_areas_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "waitlist_report"
      referencedColumns: ["club_id"]
    }
                  ]
                },"club_boosts": {
                  Row: {
                    "club_id": number,"created_at": string,"created_by": string | null,"ends_at": string,"event_id": string | null,"id": number,"multiplier": number,"source": string,"starts_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "club_id": number,"created_at"?: string,"created_by"?: string | null,"ends_at": string,"event_id"?: string | null,"id"?: never,"multiplier"?: number,"source"?: string,"starts_at": string
                  }
                  Update: {
                    "club_id"?: number,"created_at"?: string,"created_by"?: string | null,"ends_at"?: string,"event_id"?: string | null,"id"?: never,"multiplier"?: number,"source"?: string,"starts_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "club_boosts_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "club_map_pins"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "club_boosts_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "clubs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "club_boosts_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "waitlist_report"
      referencedColumns: ["club_id"]
    },{
      foreignKeyName: "club_boosts_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "club_events"
      referencedColumns: ["id"]
    }
                  ]
                },"club_claims": {
                  Row: {
                    "club_id": number,"contact_name": string,"created_at": string,"decided_at": string | null,"decided_by": string | null,"decision_note": string | null,"domain_match": boolean,"id": number,"message": string | null,"phone": string | null,"role_at_club": string,"status": Database["public"]['Enums']["claim_status"],"user_id": string,"work_email": string
                  }
                  ComputedFields: never
                  Insert: {
                    "club_id": number,"contact_name": string,"created_at"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"decision_note"?: string | null,"domain_match"?: boolean,"id"?: never,"message"?: string | null,"phone"?: string | null,"role_at_club": string,"status"?: Database["public"]['Enums']["claim_status"],"user_id": string,"work_email": string
                  }
                  Update: {
                    "club_id"?: number,"contact_name"?: string,"created_at"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"decision_note"?: string | null,"domain_match"?: boolean,"id"?: never,"message"?: string | null,"phone"?: string | null,"role_at_club"?: string,"status"?: Database["public"]['Enums']["claim_status"],"user_id"?: string,"work_email"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "club_claims_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "club_map_pins"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "club_claims_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "clubs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "club_claims_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "waitlist_report"
      referencedColumns: ["club_id"]
    }
                  ]
                },"club_coins": {
                  Row: {
                    "club_id": number,"design": number,"folder": string | null,"logo_path": string,"made_at": string,"notes": (string)[]
                  }
                  ComputedFields: never
                  Insert: {
                    "club_id": number,"design"?: number,"folder"?: string | null,"logo_path": string,"made_at"?: string,"notes"?: (string)[]
                  }
                  Update: {
                    "club_id"?: number,"design"?: number,"folder"?: string | null,"logo_path"?: string,"made_at"?: string,"notes"?: (string)[]
                  }
                  Relationships: [
                    {
      foreignKeyName: "club_coins_club_id_fkey"
      columns: ["club_id"]
isOneToOne: true
      referencedRelation: "club_map_pins"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "club_coins_club_id_fkey"
      columns: ["club_id"]
isOneToOne: true
      referencedRelation: "clubs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "club_coins_club_id_fkey"
      columns: ["club_id"]
isOneToOne: true
      referencedRelation: "waitlist_report"
      referencedColumns: ["club_id"]
    }
                  ]
                },"club_contacts": {
                  Row: {
                    "club_id": number,"contact_name": string | null,"email": string | null,"last_contacted_at": string | null,"notes": string | null,"phone": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "club_id": number,"contact_name"?: string | null,"email"?: string | null,"last_contacted_at"?: string | null,"notes"?: string | null,"phone"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "club_id"?: number,"contact_name"?: string | null,"email"?: string | null,"last_contacted_at"?: string | null,"notes"?: string | null,"phone"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "club_contacts_club_id_fkey"
      columns: ["club_id"]
isOneToOne: true
      referencedRelation: "club_map_pins"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "club_contacts_club_id_fkey"
      columns: ["club_id"]
isOneToOne: true
      referencedRelation: "clubs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "club_contacts_club_id_fkey"
      columns: ["club_id"]
isOneToOne: true
      referencedRelation: "waitlist_report"
      referencedColumns: ["club_id"]
    }
                  ]
                },"club_crown_prizes": {
                  Row: {
                    "active": boolean,"club_id": number,"details": string | null,"id": number,"kind": string,"month": string,"title": string | null,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"club_id": number,"details"?: string | null,"id"?: never,"kind"?: string,"month": string,"title"?: string | null,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "active"?: boolean,"club_id"?: number,"details"?: string | null,"id"?: never,"kind"?: string,"month"?: string,"title"?: string | null,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "club_crown_prizes_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "club_map_pins"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "club_crown_prizes_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "clubs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "club_crown_prizes_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "waitlist_report"
      referencedColumns: ["club_id"]
    }
                  ]
                },"club_event_people": {
                  Row: {
                    "event_id": string,"first_name": string | null,"id": number,"joined_at": string,"offered_until": string | null,"state": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "event_id": string,"first_name"?: string | null,"id"?: never,"joined_at"?: string,"offered_until"?: string | null,"state": string,"user_id": string
                  }
                  Update: {
                    "event_id"?: string,"first_name"?: string | null,"id"?: never,"joined_at"?: string,"offered_until"?: string | null,"state"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "club_event_people_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "club_events"
      referencedColumns: ["id"]
    }
                  ]
                },"club_event_scans": {
                  Row: {
                    "created_at": string,"event_id": string,"first_visit": boolean,"scan_id": number,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"event_id": string,"first_visit"?: boolean,"scan_id": number,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"event_id"?: string,"first_visit"?: boolean,"scan_id"?: number,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "club_event_scans_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "club_events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "club_event_scans_scan_id_fkey"
      columns: ["scan_id"]
isOneToOne: false
      referencedRelation: "scans"
      referencedColumns: ["id"]
    }
                  ]
                },"club_events": {
                  Row: {
                    "adults_only": boolean,"booking": string,"booking_url": string | null,"club_id": number,"created_at": string,"created_by": string | null,"details": string | null,"ends_at": string,"id": string,"kind": string,"level": string,"listed": number | null,"off_message": string | null,"places": number | null,"price_pence": number | null,"reminded_at": string | null,"repeats": boolean,"series_id": string | null,"starts_at": string,"status": string,"taps": number,"tidied_at": string | null,"title": string,"told_at": string | null,"updated_at": string,"event_scan_from": string | null,"event_scan_until": string | null
                  }
                  ComputedFields: "event_scan_from" | "event_scan_until"
                  Insert: {
                    "adults_only"?: boolean,"booking": string,"booking_url"?: string | null,"club_id": number,"created_at"?: string,"created_by"?: string | null,"details"?: string | null,"ends_at": string,"id"?: string,"kind": string,"level"?: string,"listed"?: number | null,"off_message"?: string | null,"places"?: number | null,"price_pence"?: number | null,"reminded_at"?: string | null,"repeats"?: boolean,"series_id"?: string | null,"starts_at": string,"status"?: string,"taps"?: number,"tidied_at"?: string | null,"title": string,"told_at"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "adults_only"?: boolean,"booking"?: string,"booking_url"?: string | null,"club_id"?: number,"created_at"?: string,"created_by"?: string | null,"details"?: string | null,"ends_at"?: string,"id"?: string,"kind"?: string,"level"?: string,"listed"?: number | null,"off_message"?: string | null,"places"?: number | null,"price_pence"?: number | null,"reminded_at"?: string | null,"repeats"?: boolean,"series_id"?: string | null,"starts_at"?: string,"status"?: string,"taps"?: number,"tidied_at"?: string | null,"title"?: string,"told_at"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "club_events_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "club_map_pins"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "club_events_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "clubs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "club_events_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "waitlist_report"
      referencedColumns: ["club_id"]
    }
                  ]
                },"club_facilities": {
                  Row: {
                    "club_id": number,"facility_id": number
                  }
                  ComputedFields: never
                  Insert: {
                    "club_id": number,"facility_id": number
                  }
                  Update: {
                    "club_id"?: number,"facility_id"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "club_facilities_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "club_map_pins"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "club_facilities_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "clubs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "club_facilities_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "waitlist_report"
      referencedColumns: ["club_id"]
    },{
      foreignKeyName: "club_facilities_facility_id_fkey"
      columns: ["facility_id"]
isOneToOne: false
      referencedRelation: "facilities"
      referencedColumns: ["id"]
    }
                  ]
                },"club_follows": {
                  Row: {
                    "club_id": number,"created_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "club_id": number,"created_at"?: string,"user_id": string
                  }
                  Update: {
                    "club_id"?: number,"created_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "club_follows_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "club_map_pins"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "club_follows_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "clubs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "club_follows_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "waitlist_report"
      referencedColumns: ["club_id"]
    }
                  ]
                },"club_hours": {
                  Row: {
                    "closed": boolean,"closes": string | null,"club_id": number,"opens": string | null,"weekday": number
                  }
                  ComputedFields: never
                  Insert: {
                    "closed"?: boolean,"closes"?: string | null,"club_id": number,"opens"?: string | null,"weekday": number
                  }
                  Update: {
                    "closed"?: boolean,"closes"?: string | null,"club_id"?: number,"opens"?: string | null,"weekday"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "club_hours_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "club_map_pins"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "club_hours_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "clubs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "club_hours_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "waitlist_report"
      referencedColumns: ["club_id"]
    }
                  ]
                },"club_invites": {
                  Row: {
                    "claimed_at": string | null,"claimed_by": string | null,"club_id": number,"contact_name": string | null,"created_at": string,"email": string,"expires_at": string,"id": number,"offer": string | null,"opened_at": string | null,"revoked_at": string | null,"sent_by": string | null,"token_hash": string
                  }
                  ComputedFields: never
                  Insert: {
                    "claimed_at"?: string | null,"claimed_by"?: string | null,"club_id": number,"contact_name"?: string | null,"created_at"?: string,"email": string,"expires_at": string,"id"?: never,"offer"?: string | null,"opened_at"?: string | null,"revoked_at"?: string | null,"sent_by"?: string | null,"token_hash": string
                  }
                  Update: {
                    "claimed_at"?: string | null,"claimed_by"?: string | null,"club_id"?: number,"contact_name"?: string | null,"created_at"?: string,"email"?: string,"expires_at"?: string,"id"?: never,"offer"?: string | null,"opened_at"?: string | null,"revoked_at"?: string | null,"sent_by"?: string | null,"token_hash"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "club_invites_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "club_map_pins"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "club_invites_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "clubs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "club_invites_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "waitlist_report"
      referencedColumns: ["club_id"]
    }
                  ]
                },"club_media": {
                  Row: {
                    "bytes": number,"club_id": number,"created_at": string,"created_by": string | null,"height": number | null,"id": number,"kind": string,"mime": string,"path": string,"seconds": number | null,"sort": number,"width": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "bytes": number,"club_id": number,"created_at"?: string,"created_by"?: string | null,"height"?: number | null,"id"?: never,"kind": string,"mime": string,"path": string,"seconds"?: number | null,"sort"?: number,"width"?: number | null
                  }
                  Update: {
                    "bytes"?: number,"club_id"?: number,"created_at"?: string,"created_by"?: string | null,"height"?: number | null,"id"?: never,"kind"?: string,"mime"?: string,"path"?: string,"seconds"?: number | null,"sort"?: number,"width"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "club_media_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "club_map_pins"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "club_media_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "clubs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "club_media_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "waitlist_report"
      referencedColumns: ["club_id"]
    }
                  ]
                },"club_members": {
                  Row: {
                    "club_id": number,"created_at": string,"role": Database["public"]['Enums']["club_member_role"],"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "club_id": number,"created_at"?: string,"role"?: Database["public"]['Enums']["club_member_role"],"user_id": string
                  }
                  Update: {
                    "club_id"?: number,"created_at"?: string,"role"?: Database["public"]['Enums']["club_member_role"],"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "club_members_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "club_map_pins"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "club_members_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "clubs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "club_members_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "waitlist_report"
      referencedColumns: ["club_id"]
    }
                  ]
                },"club_perks": {
                  Row: {
                    "active": boolean,"club_id": number,"created_at": string,"details": string | null,"first_scan_only": boolean,"id": number,"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"club_id": number,"created_at"?: string,"details"?: string | null,"first_scan_only"?: boolean,"id"?: never,"title": string
                  }
                  Update: {
                    "active"?: boolean,"club_id"?: number,"created_at"?: string,"details"?: string | null,"first_scan_only"?: boolean,"id"?: never,"title"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "club_perks_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "club_map_pins"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "club_perks_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "clubs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "club_perks_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "waitlist_report"
      referencedColumns: ["club_id"]
    }
                  ]
                },"club_place_checks": {
                  Row: {
                    "applied_at": string | null,"checked_at": string,"city": string,"club_id": number,"country": string | null,"county": string | null,"distance_m": number | null,"postcode": string | null,"source": string,"source_url": string | null,"town": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "applied_at"?: string | null,"checked_at"?: string,"city": string,"club_id": number,"country"?: string | null,"county"?: string | null,"distance_m"?: number | null,"postcode"?: string | null,"source": string,"source_url"?: string | null,"town"?: string | null
                  }
                  Update: {
                    "applied_at"?: string | null,"checked_at"?: string,"city"?: string,"club_id"?: number,"country"?: string | null,"county"?: string | null,"distance_m"?: number | null,"postcode"?: string | null,"source"?: string,"source_url"?: string | null,"town"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "club_place_checks_club_id_fkey"
      columns: ["club_id"]
isOneToOne: true
      referencedRelation: "club_map_pins"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "club_place_checks_club_id_fkey"
      columns: ["club_id"]
isOneToOne: true
      referencedRelation: "clubs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "club_place_checks_club_id_fkey"
      columns: ["club_id"]
isOneToOne: true
      referencedRelation: "waitlist_report"
      referencedColumns: ["club_id"]
    }
                  ]
                },"club_reports": {
                  Row: {
                    "club_id": number,"club_message": string | null,"created_at": string,"handled_by": string | null,"id": number,"note": string | null,"reason": string,"status": string,"updated_at": string,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "club_id": number,"club_message"?: string | null,"created_at"?: string,"handled_by"?: string | null,"id"?: never,"note"?: string | null,"reason": string,"status"?: string,"updated_at"?: string,"user_id"?: string | null
                  }
                  Update: {
                    "club_id"?: number,"club_message"?: string | null,"created_at"?: string,"handled_by"?: string | null,"id"?: never,"note"?: string | null,"reason"?: string,"status"?: string,"updated_at"?: string,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "club_reports_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "club_map_pins"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "club_reports_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "clubs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "club_reports_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "waitlist_report"
      referencedColumns: ["club_id"]
    }
                  ]
                },"club_review_stats": {
                  Row: {
                    "atmosphere": number | null,"average": number | null,"club_id": number,"courts": number | null,"facilities": number | null,"live_count": number,"updated_at": string,"value": number | null,"verified_count": number
                  }
                  ComputedFields: never
                  Insert: {
                    "atmosphere"?: number | null,"average"?: number | null,"club_id": number,"courts"?: number | null,"facilities"?: number | null,"live_count"?: number,"updated_at"?: string,"value"?: number | null,"verified_count"?: number
                  }
                  Update: {
                    "atmosphere"?: number | null,"average"?: number | null,"club_id"?: number,"courts"?: number | null,"facilities"?: number | null,"live_count"?: number,"updated_at"?: string,"value"?: number | null,"verified_count"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "club_review_stats_club_id_fkey"
      columns: ["club_id"]
isOneToOne: true
      referencedRelation: "club_map_pins"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "club_review_stats_club_id_fkey"
      columns: ["club_id"]
isOneToOne: true
      referencedRelation: "clubs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "club_review_stats_club_id_fkey"
      columns: ["club_id"]
isOneToOne: true
      referencedRelation: "waitlist_report"
      referencedColumns: ["club_id"]
    }
                  ]
                },"club_scan_codes": {
                  Row: {
                    "club_id": number,"code": string,"created_at": string,"rotated_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "club_id": number,"code": string,"created_at"?: string,"rotated_at"?: string | null
                  }
                  Update: {
                    "club_id"?: number,"code"?: string,"created_at"?: string,"rotated_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "club_scan_codes_club_id_fkey"
      columns: ["club_id"]
isOneToOne: true
      referencedRelation: "club_map_pins"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "club_scan_codes_club_id_fkey"
      columns: ["club_id"]
isOneToOne: true
      referencedRelation: "clubs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "club_scan_codes_club_id_fkey"
      columns: ["club_id"]
isOneToOne: true
      referencedRelation: "waitlist_report"
      referencedColumns: ["club_id"]
    }
                  ]
                },"club_subscriptions": {
                  Row: {
                    "billing": string,"chosen_by": string | null,"club_id": number,"contract_agreed_at": string | null,"current_period_end": string | null,"ends_at": string | null,"flagship": boolean,"founding": boolean,"started_at": string | null,"status": string,"stripe_customer_id": string | null,"stripe_subscription_id": string | null,"tier": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "billing": string,"chosen_by"?: string | null,"club_id": number,"contract_agreed_at"?: string | null,"current_period_end"?: string | null,"ends_at"?: string | null,"flagship"?: boolean,"founding"?: boolean,"started_at"?: string | null,"status"?: string,"stripe_customer_id"?: string | null,"stripe_subscription_id"?: string | null,"tier": string,"updated_at"?: string
                  }
                  Update: {
                    "billing"?: string,"chosen_by"?: string | null,"club_id"?: number,"contract_agreed_at"?: string | null,"current_period_end"?: string | null,"ends_at"?: string | null,"flagship"?: boolean,"founding"?: boolean,"started_at"?: string | null,"status"?: string,"stripe_customer_id"?: string | null,"stripe_subscription_id"?: string | null,"tier"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "club_subscriptions_club_id_fkey"
      columns: ["club_id"]
isOneToOne: true
      referencedRelation: "club_map_pins"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "club_subscriptions_club_id_fkey"
      columns: ["club_id"]
isOneToOne: true
      referencedRelation: "clubs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "club_subscriptions_club_id_fkey"
      columns: ["club_id"]
isOneToOne: true
      referencedRelation: "waitlist_report"
      referencedColumns: ["club_id"]
    }
                  ]
                },"club_wants": {
                  Row: {
                    "club_id": number,"created_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "club_id": number,"created_at"?: string,"user_id": string
                  }
                  Update: {
                    "club_id"?: number,"created_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "club_wants_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "club_map_pins"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "club_wants_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "clubs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "club_wants_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "waitlist_report"
      referencedColumns: ["club_id"]
    }
                  ]
                },"clubs": {
                  Row: {
                    "address_line": string | null,"booking_url": string | null,"chappers_episode_url": string | null,"chappers_rating": number | null,"coast_miles": number | null,"coast_side": string | null,"country_code": string,"courts_note": string | null,"created_at": string,"description": string | null,"google_place_id": string | null,"google_synced_at": string | null,"has_booking": boolean,"id": number,"indoor_courts": number | null,"inside_m25": boolean | null,"instagram_handle": string | null,"island": boolean | null,"location": unknown,"location_precision": Database["public"]['Enums']["location_precision"],"merged_into": number | null,"name": string,"nation": string | null,"on_chappers_tour": boolean,"osm_ref": string | null,"outdoor_courts": number | null,"partner_since": string | null,"partner_status": Database["public"]['Enums']["partner_status"],"postcode": string | null,"price_from_pence": number | null,"public_phone": string | null,"slug": string,"source": string,"status": Database["public"]['Enums']["club_status"],"tour_ref": string | null,"town": string | null,"updated_at": string,"website_url": string | null,"club_tags": (string)[] | null
                  }
                  ComputedFields: "club_tags"
                  Insert: {
                    "address_line"?: string | null,"booking_url"?: string | null,"chappers_episode_url"?: string | null,"chappers_rating"?: number | null,"coast_miles"?: number | null,"coast_side"?: string | null,"country_code"?: string,"courts_note"?: string | null,"created_at"?: string,"description"?: string | null,"google_place_id"?: string | null,"google_synced_at"?: string | null,"has_booking"?: boolean,"id"?: never,"indoor_courts"?: number | null,"inside_m25"?: boolean | null,"instagram_handle"?: string | null,"island"?: boolean | null,"location": unknown,"location_precision"?: Database["public"]['Enums']["location_precision"],"merged_into"?: number | null,"name": string,"nation"?: string | null,"on_chappers_tour"?: boolean,"osm_ref"?: string | null,"outdoor_courts"?: number | null,"partner_since"?: string | null,"partner_status"?: Database["public"]['Enums']["partner_status"],"postcode"?: string | null,"price_from_pence"?: number | null,"public_phone"?: string | null,"slug": string,"source"?: string,"status"?: Database["public"]['Enums']["club_status"],"tour_ref"?: string | null,"town"?: string | null,"updated_at"?: string,"website_url"?: string | null
                  }
                  Update: {
                    "address_line"?: string | null,"booking_url"?: string | null,"chappers_episode_url"?: string | null,"chappers_rating"?: number | null,"coast_miles"?: number | null,"coast_side"?: string | null,"country_code"?: string,"courts_note"?: string | null,"created_at"?: string,"description"?: string | null,"google_place_id"?: string | null,"google_synced_at"?: string | null,"has_booking"?: boolean,"id"?: never,"indoor_courts"?: number | null,"inside_m25"?: boolean | null,"instagram_handle"?: string | null,"island"?: boolean | null,"location"?: unknown,"location_precision"?: Database["public"]['Enums']["location_precision"],"merged_into"?: number | null,"name"?: string,"nation"?: string | null,"on_chappers_tour"?: boolean,"osm_ref"?: string | null,"outdoor_courts"?: number | null,"partner_since"?: string | null,"partner_status"?: Database["public"]['Enums']["partner_status"],"postcode"?: string | null,"price_from_pence"?: number | null,"public_phone"?: string | null,"slug"?: string,"source"?: string,"status"?: Database["public"]['Enums']["club_status"],"tour_ref"?: string | null,"town"?: string | null,"updated_at"?: string,"website_url"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "clubs_merged_into_fkey"
      columns: ["merged_into"]
isOneToOne: false
      referencedRelation: "club_map_pins"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "clubs_merged_into_fkey"
      columns: ["merged_into"]
isOneToOne: false
      referencedRelation: "clubs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "clubs_merged_into_fkey"
      columns: ["merged_into"]
isOneToOne: false
      referencedRelation: "waitlist_report"
      referencedColumns: ["club_id"]
    }
                  ]
                },"coin_events": {
                  Row: {
                    "amount": number,"created_at": string,"id": number,"item_id": number | null,"level": number | null,"product_id": string | null,"quest_id": number | null,"quest_step": number,"reason": string,"reward_id": number | null,"season": string | null,"store_event": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"created_at"?: string,"id"?: never,"item_id"?: number | null,"level"?: number | null,"product_id"?: string | null,"quest_id"?: number | null,"quest_step"?: number,"reason": string,"reward_id"?: number | null,"season"?: string | null,"store_event"?: string | null,"user_id": string
                  }
                  Update: {
                    "amount"?: number,"created_at"?: string,"id"?: never,"item_id"?: number | null,"level"?: number | null,"product_id"?: string | null,"quest_id"?: number | null,"quest_step"?: number,"reason"?: string,"reward_id"?: number | null,"season"?: string | null,"store_event"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "coin_events_item_id_fkey"
      columns: ["item_id"]
isOneToOne: false
      referencedRelation: "items"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "coin_events_quest_id_fkey"
      columns: ["quest_id"]
isOneToOne: false
      referencedRelation: "my_quests"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "coin_events_quest_id_fkey"
      columns: ["quest_id"]
isOneToOne: false
      referencedRelation: "quests"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "coin_events_reward_id_fkey"
      columns: ["reward_id"]
isOneToOne: false
      referencedRelation: "reward_code_report"
      referencedColumns: ["reward_id"]
    },{
      foreignKeyName: "coin_events_reward_id_fkey"
      columns: ["reward_id"]
isOneToOne: false
      referencedRelation: "reward_stock"
      referencedColumns: ["reward_id"]
    },{
      foreignKeyName: "coin_events_reward_id_fkey"
      columns: ["reward_id"]
isOneToOne: false
      referencedRelation: "rewards"
      referencedColumns: ["id"]
    }
                  ]
                },"coin_products": {
                  Row: {
                    "active": boolean,"coins": number,"discount_pct": number | null,"kind": string,"label": string | null,"product_id": string,"sort": number
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"coins": number,"discount_pct"?: number | null,"kind": string,"label"?: string | null,"product_id": string,"sort"?: number
                  }
                  Update: {
                    "active"?: boolean,"coins"?: number,"discount_pct"?: number | null,"kind"?: string,"label"?: string | null,"product_id"?: string,"sort"?: number
                  }
                  Relationships: [
                    
                  ]
                },"court_alert_log": {
                  Row: {
                    "post_id": number,"sent_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "post_id": number,"sent_at"?: string,"user_id": string
                  }
                  Update: {
                    "post_id"?: number,"sent_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "court_alert_log_post_id_fkey"
      columns: ["post_id"]
isOneToOne: false
      referencedRelation: "court_posts"
      referencedColumns: ["id"]
    }
                  ]
                },"court_alerts": {
                  Row: {
                    "centre": unknown,"miles": number,"only_free": boolean,"only_new": boolean,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "centre": unknown,"miles"?: number,"only_free"?: boolean,"only_new"?: boolean,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "centre"?: unknown,"miles"?: number,"only_free"?: boolean,"only_new"?: boolean,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"court_asks": {
                  Row: {
                    "answer": string | null,"answered_at": string | null,"asker": string,"created_at": string,"post_id": number,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "answer"?: string | null,"answered_at"?: string | null,"asker": string,"created_at"?: string,"post_id": number,"user_id": string
                  }
                  Update: {
                    "answer"?: string | null,"answered_at"?: string | null,"asker"?: string,"created_at"?: string,"post_id"?: number,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "court_asks_post_id_fkey"
      columns: ["post_id"]
isOneToOne: false
      referencedRelation: "court_posts"
      referencedColumns: ["id"]
    }
                  ]
                },"court_posts": {
                  Row: {
                    "booking_url": string,"club_id": number,"created_at": string,"created_by": string | null,"gone_at": string | null,"id": number,"minutes": number,"price_pence": number | null,"starts_at": string,"told": number
                  }
                  ComputedFields: never
                  Insert: {
                    "booking_url": string,"club_id": number,"created_at"?: string,"created_by"?: string | null,"gone_at"?: string | null,"id"?: never,"minutes": number,"price_pence"?: number | null,"starts_at": string,"told"?: number
                  }
                  Update: {
                    "booking_url"?: string,"club_id"?: number,"created_at"?: string,"created_by"?: string | null,"gone_at"?: string | null,"id"?: never,"minutes"?: number,"price_pence"?: number | null,"starts_at"?: string,"told"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "court_posts_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "club_map_pins"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "court_posts_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "clubs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "court_posts_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "waitlist_report"
      referencedColumns: ["club_id"]
    }
                  ]
                },"crew_fixture_dates": {
                  Row: {
                    "agreed_at": string | null,"club_id": number | null,"fixture_id": string,"home_crew": number,"id": number,"reminded_at": string | null,"score": Json | null,"scored_at": string | null,"scored_by": number | null,"starts_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "agreed_at"?: string | null,"club_id"?: number | null,"fixture_id": string,"home_crew": number,"id"?: never,"reminded_at"?: string | null,"score"?: Json | null,"scored_at"?: string | null,"scored_by"?: number | null,"starts_at"?: string | null
                  }
                  Update: {
                    "agreed_at"?: string | null,"club_id"?: number | null,"fixture_id"?: string,"home_crew"?: number,"id"?: never,"reminded_at"?: string | null,"score"?: Json | null,"scored_at"?: string | null,"scored_by"?: number | null,"starts_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "crew_fixture_dates_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "club_map_pins"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "crew_fixture_dates_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "clubs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "crew_fixture_dates_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "waitlist_report"
      referencedColumns: ["club_id"]
    },{
      foreignKeyName: "crew_fixture_dates_fixture_id_fkey"
      columns: ["fixture_id"]
isOneToOne: false
      referencedRelation: "crew_fixtures"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "crew_fixture_dates_home_crew_fkey"
      columns: ["home_crew"]
isOneToOne: false
      referencedRelation: "crews"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "crew_fixture_dates_scored_by_fkey"
      columns: ["scored_by"]
isOneToOne: false
      referencedRelation: "crews"
      referencedColumns: ["id"]
    }
                  ]
                },"crew_fixture_players": {
                  Row: {
                    "coming": boolean,"created_at": string,"crew_id": number,"date_id": number,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "coming": boolean,"created_at"?: string,"crew_id": number,"date_id": number,"user_id": string
                  }
                  Update: {
                    "coming"?: boolean,"created_at"?: string,"crew_id"?: number,"date_id"?: number,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "crew_fixture_players_crew_id_fkey"
      columns: ["crew_id"]
isOneToOne: false
      referencedRelation: "crews"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "crew_fixture_players_date_id_fkey"
      columns: ["date_id"]
isOneToOne: false
      referencedRelation: "crew_fixture_dates"
      referencedColumns: ["id"]
    }
                  ]
                },"crew_fixtures": {
                  Row: {
                    "courts": number,"created_at": string,"from_crew": number,"id": string,"status": string,"to_crew": number,"turn": number | null,"two_dates": boolean,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "courts"?: number,"created_at"?: string,"from_crew": number,"id"?: string,"status"?: string,"to_crew": number,"turn"?: number | null,"two_dates"?: boolean,"updated_at"?: string
                  }
                  Update: {
                    "courts"?: number,"created_at"?: string,"from_crew"?: number,"id"?: string,"status"?: string,"to_crew"?: number,"turn"?: number | null,"two_dates"?: boolean,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "crew_fixtures_from_crew_fkey"
      columns: ["from_crew"]
isOneToOne: false
      referencedRelation: "crews"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "crew_fixtures_to_crew_fkey"
      columns: ["to_crew"]
isOneToOne: false
      referencedRelation: "crews"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "crew_fixtures_turn_fkey"
      columns: ["turn"]
isOneToOne: false
      referencedRelation: "crews"
      referencedColumns: ["id"]
    }
                  ]
                },"crew_invites": {
                  Row: {
                    "created_at": string,"crew_id": number,"invited_by": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"crew_id": number,"invited_by": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"crew_id"?: number,"invited_by"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "crew_invites_crew_id_fkey"
      columns: ["crew_id"]
isOneToOne: false
      referencedRelation: "crews"
      referencedColumns: ["id"]
    }
                  ]
                },"crew_levels": {
                  Row: {
                    "banners": (string)[],"level": number,"unlock": string | null,"xp": number
                  }
                  ComputedFields: never
                  Insert: {
                    "banners"?: (string)[],"level": number,"unlock"?: string | null,"xp": number
                  }
                  Update: {
                    "banners"?: (string)[],"level"?: number,"unlock"?: string | null,"xp"?: number
                  }
                  Relationships: [
                    
                  ]
                },"crew_matches": {
                  Row: {
                    "a1": string | null,"a2": string | null,"added_by": string | null,"agreed_at": string | null,"b1": string | null,"b2": string | null,"club_id": number,"created_at": string,"crew_id": number,"finished": boolean,"id": number,"played_on": string,"scored_at": string,"sets": NonNullable<Json>,"waiting_on": string,"winner": string
                  }
                  ComputedFields: never
                  Insert: {
                    "a1"?: string | null,"a2"?: string | null,"added_by"?: string | null,"agreed_at"?: string | null,"b1"?: string | null,"b2"?: string | null,"club_id": number,"created_at"?: string,"crew_id": number,"finished"?: boolean,"id"?: never,"played_on": string,"scored_at"?: string,"sets": NonNullable<Json>,"waiting_on"?: string,"winner": string
                  }
                  Update: {
                    "a1"?: string | null,"a2"?: string | null,"added_by"?: string | null,"agreed_at"?: string | null,"b1"?: string | null,"b2"?: string | null,"club_id"?: number,"created_at"?: string,"crew_id"?: number,"finished"?: boolean,"id"?: never,"played_on"?: string,"scored_at"?: string,"sets"?: NonNullable<Json>,"waiting_on"?: string,"winner"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "crew_matches_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "club_map_pins"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "crew_matches_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "clubs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "crew_matches_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "waitlist_report"
      referencedColumns: ["club_id"]
    },{
      foreignKeyName: "crew_matches_crew_id_fkey"
      columns: ["crew_id"]
isOneToOne: false
      referencedRelation: "crews"
      referencedColumns: ["id"]
    }
                  ]
                },"crew_members": {
                  Row: {
                    "crew_id": number,"id": number,"joined_at": string,"left_at": string | null,"removed": boolean,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "crew_id": number,"id"?: never,"joined_at"?: string,"left_at"?: string | null,"removed"?: boolean,"user_id": string
                  }
                  Update: {
                    "crew_id"?: number,"id"?: never,"joined_at"?: string,"left_at"?: string | null,"removed"?: boolean,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "crew_members_crew_id_fkey"
      columns: ["crew_id"]
isOneToOne: false
      referencedRelation: "crews"
      referencedColumns: ["id"]
    }
                  ]
                },"crew_name_reports": {
                  Row: {
                    "created_at": string,"crew_id": number,"decided_at": string | null,"decided_by": string | null,"id": number,"name": string,"reporter_id": string,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"crew_id": number,"decided_at"?: string | null,"decided_by"?: string | null,"id"?: never,"name": string,"reporter_id": string,"status"?: string
                  }
                  Update: {
                    "created_at"?: string,"crew_id"?: number,"decided_at"?: string | null,"decided_by"?: string | null,"id"?: never,"name"?: string,"reporter_id"?: string,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "crew_name_reports_crew_id_fkey"
      columns: ["crew_id"]
isOneToOne: false
      referencedRelation: "crews"
      referencedColumns: ["id"]
    }
                  ]
                },"crew_quest_progress": {
                  Row: {
                    "completed_at": string | null,"crew_id": number,"goal": number | null,"hunters": number,"moved_at": string,"progress": number,"quest_id": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "completed_at"?: string | null,"crew_id": number,"goal"?: number | null,"hunters"?: number,"moved_at"?: string,"progress"?: number,"quest_id": number,"updated_at"?: string
                  }
                  Update: {
                    "completed_at"?: string | null,"crew_id"?: number,"goal"?: number | null,"hunters"?: number,"moved_at"?: string,"progress"?: number,"quest_id"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "crew_quest_progress_crew_id_fkey"
      columns: ["crew_id"]
isOneToOne: false
      referencedRelation: "crews"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "crew_quest_progress_quest_id_fkey"
      columns: ["quest_id"]
isOneToOne: false
      referencedRelation: "my_quests"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "crew_quest_progress_quest_id_fkey"
      columns: ["quest_id"]
isOneToOne: false
      referencedRelation: "quests"
      referencedColumns: ["id"]
    }
                  ]
                },"crew_seasons_seen": {
                  Row: {
                    "season": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "season": string,"user_id": string
                  }
                  Update: {
                    "season"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"crew_xp_events": {
                  Row: {
                    "amount": number,"created_at": string,"crew_id": number,"id": number,"reason": string,"ref": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"created_at"?: string,"crew_id": number,"id"?: never,"reason": string,"ref": string
                  }
                  Update: {
                    "amount"?: number,"created_at"?: string,"crew_id"?: number,"id"?: never,"reason"?: string,"ref"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "crew_xp_events_crew_id_fkey"
      columns: ["crew_id"]
isOneToOne: false
      referencedRelation: "crews"
      referencedColumns: ["id"]
    }
                  ]
                },"crews": {
                  Row: {
                    "banner": string,"captain": string | null,"created_at": string,"id": number,"initials": string | null,"name": string | null,"updated_at": string,"crew_initials": string | null
                  }
                  ComputedFields: "crew_initials"
                  Insert: {
                    "banner"?: string,"captain"?: string | null,"created_at"?: string,"id"?: never,"initials"?: string | null,"name"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "banner"?: string,"captain"?: string | null,"created_at"?: string,"id"?: never,"initials"?: string | null,"name"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"crown_winners": {
                  Row: {
                    "club_id": number,"created_at": string,"id": number,"month": string,"prize": Json | null,"prize_given_at": string | null,"prize_until": string | null,"seen_at": string | null,"user_id": string,"visits": number
                  }
                  ComputedFields: never
                  Insert: {
                    "club_id": number,"created_at"?: string,"id"?: never,"month": string,"prize"?: Json | null,"prize_given_at"?: string | null,"prize_until"?: string | null,"seen_at"?: string | null,"user_id": string,"visits": number
                  }
                  Update: {
                    "club_id"?: number,"created_at"?: string,"id"?: never,"month"?: string,"prize"?: Json | null,"prize_given_at"?: string | null,"prize_until"?: string | null,"seen_at"?: string | null,"user_id"?: string,"visits"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "crown_winners_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "club_map_pins"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "crown_winners_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "clubs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "crown_winners_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "waitlist_report"
      referencedColumns: ["club_id"]
    }
                  ]
                },"event_interests": {
                  Row: {
                    "centre": unknown,"created_at": string,"kind": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "centre": unknown,"created_at"?: string,"kind": string,"user_id": string
                  }
                  Update: {
                    "centre"?: unknown,"created_at"?: string,"kind"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"facilities": {
                  Row: {
                    "category": Database["public"]['Enums']["facility_category"],"icon": string | null,"id": number,"label": string,"slug": string,"sort_order": number
                  }
                  ComputedFields: never
                  Insert: {
                    "category"?: Database["public"]['Enums']["facility_category"],"icon"?: string | null,"id"?: never,"label": string,"slug": string,"sort_order"?: number
                  }
                  Update: {
                    "category"?: Database["public"]['Enums']["facility_category"],"icon"?: string | null,"id"?: never,"label"?: string,"slug"?: string,"sort_order"?: number
                  }
                  Relationships: [
                    
                  ]
                },"free_match_notes": {
                  Row: {
                    "day": string,"part": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "day": string,"part": string,"user_id": string
                  }
                  Update: {
                    "day"?: string,"part"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"free_slots": {
                  Row: {
                    "day": string,"part": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "day": string,"part": string,"user_id": string
                  }
                  Update: {
                    "day"?: string,"part"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"free_weekly": {
                  Row: {
                    "part": string,"user_id": string,"weekday": number
                  }
                  ComputedFields: never
                  Insert: {
                    "part": string,"user_id": string,"weekday": number
                  }
                  Update: {
                    "part"?: string,"user_id"?: string,"weekday"?: number
                  }
                  Relationships: [
                    
                  ]
                },"friendships": {
                  Row: {
                    "accepted_at": string | null,"addressee": string,"created_at": string,"requester": string,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted_at"?: string | null,"addressee": string,"created_at"?: string,"requester": string,"status"?: string
                  }
                  Update: {
                    "accepted_at"?: string | null,"addressee"?: string,"created_at"?: string,"requester"?: string,"status"?: string
                  }
                  Relationships: [
                    
                  ]
                },"game_guests": {
                  Row: {
                    "booked": boolean,"created_at": string,"device": string,"game_id": string,"has_spot": boolean,"id": number,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "booked"?: boolean,"created_at"?: string,"device": string,"game_id": string,"has_spot"?: boolean,"id"?: never,"name": string
                  }
                  Update: {
                    "booked"?: boolean,"created_at"?: string,"device"?: string,"game_id"?: string,"has_spot"?: boolean,"id"?: never,"name"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "game_guests_game_id_fkey"
      columns: ["game_id"]
isOneToOne: false
      referencedRelation: "games"
      referencedColumns: ["id"]
    }
                  ]
                },"game_players": {
                  Row: {
                    "booked": boolean,"created_at": string,"game_id": string,"status": string,"updated_at": string,"user_id": string,"via": string
                  }
                  ComputedFields: never
                  Insert: {
                    "booked"?: boolean,"created_at"?: string,"game_id": string,"status": string,"updated_at"?: string,"user_id": string,"via": string
                  }
                  Update: {
                    "booked"?: boolean,"created_at"?: string,"game_id"?: string,"status"?: string,"updated_at"?: string,"user_id"?: string,"via"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "game_players_game_id_fkey"
      columns: ["game_id"]
isOneToOne: false
      referencedRelation: "games"
      referencedColumns: ["id"]
    }
                  ]
                },"game_scores": {
                  Row: {
                    "a1": string | null,"a2": string | null,"added_at": string,"added_by": string | null,"b1": string | null,"b2": string | null,"finished": boolean,"game_id": string,"sets": NonNullable<Json>,"winner": string
                  }
                  ComputedFields: never
                  Insert: {
                    "a1"?: string | null,"a2"?: string | null,"added_at"?: string,"added_by"?: string | null,"b1"?: string | null,"b2"?: string | null,"finished"?: boolean,"game_id": string,"sets": NonNullable<Json>,"winner": string
                  }
                  Update: {
                    "a1"?: string | null,"a2"?: string | null,"added_at"?: string,"added_by"?: string | null,"b1"?: string | null,"b2"?: string | null,"finished"?: boolean,"game_id"?: string,"sets"?: NonNullable<Json>,"winner"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "game_scores_game_id_fkey"
      columns: ["game_id"]
isOneToOne: true
      referencedRelation: "games"
      referencedColumns: ["id"]
    }
                  ]
                },"games": {
                  Row: {
                    "asked_score_at": string | null,"booking_url": string | null,"cancelled_at": string | null,"club_id": number,"created_at": string,"friends_can_see": boolean,"host": string,"id": string,"link_code": string,"note": string | null,"reminded_at": string | null,"spots": number,"started_note_at": string | null,"starts_at": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "asked_score_at"?: string | null,"booking_url"?: string | null,"cancelled_at"?: string | null,"club_id": number,"created_at"?: string,"friends_can_see"?: boolean,"host": string,"id"?: string,"link_code"?: string,"note"?: string | null,"reminded_at"?: string | null,"spots"?: number,"started_note_at"?: string | null,"starts_at": string,"updated_at"?: string
                  }
                  Update: {
                    "asked_score_at"?: string | null,"booking_url"?: string | null,"cancelled_at"?: string | null,"club_id"?: number,"created_at"?: string,"friends_can_see"?: boolean,"host"?: string,"id"?: string,"link_code"?: string,"note"?: string | null,"reminded_at"?: string | null,"spots"?: number,"started_note_at"?: string | null,"starts_at"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "games_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "club_map_pins"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "games_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "clubs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "games_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "waitlist_report"
      referencedColumns: ["club_id"]
    }
                  ]
                },"held_rewards": {
                  Row: {
                    "expired_at": string | null,"held_at": string,"hold_until": string,"id": number,"level": number | null,"quest_id": number | null,"released_at": string | null,"reward_id": number,"source": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "expired_at"?: string | null,"held_at"?: string,"hold_until": string,"id"?: never,"level"?: number | null,"quest_id"?: number | null,"released_at"?: string | null,"reward_id": number,"source": string,"user_id": string
                  }
                  Update: {
                    "expired_at"?: string | null,"held_at"?: string,"hold_until"?: string,"id"?: never,"level"?: number | null,"quest_id"?: number | null,"released_at"?: string | null,"reward_id"?: number,"source"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "held_rewards_quest_id_fkey"
      columns: ["quest_id"]
isOneToOne: false
      referencedRelation: "my_quests"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "held_rewards_quest_id_fkey"
      columns: ["quest_id"]
isOneToOne: false
      referencedRelation: "quests"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "held_rewards_reward_id_fkey"
      columns: ["reward_id"]
isOneToOne: false
      referencedRelation: "reward_code_report"
      referencedColumns: ["reward_id"]
    },{
      foreignKeyName: "held_rewards_reward_id_fkey"
      columns: ["reward_id"]
isOneToOne: false
      referencedRelation: "reward_stock"
      referencedColumns: ["reward_id"]
    },{
      foreignKeyName: "held_rewards_reward_id_fkey"
      columns: ["reward_id"]
isOneToOne: false
      referencedRelation: "rewards"
      referencedColumns: ["id"]
    }
                  ]
                },"invite_codes": {
                  Row: {
                    "code": string,"created_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "code"?: string,"created_at"?: string,"user_id": string
                  }
                  Update: {
                    "code"?: string,"created_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "invite_codes_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "profile_holds"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invite_codes_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"item_art": {
                  Row: {
                    "created_at": string,"expressions": (string)[],"eye_colours": (string)[],"gender": string,"h": number,"hair_colours": (string)[],"hats": (string)[],"heads": (string)[],"id": number,"item_id": number | null,"layer": string,"path": string,"skins": (string)[],"w": number,"x": number,"y": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"expressions"?: (string)[],"eye_colours"?: (string)[],"gender"?: string,"h"?: number,"hair_colours"?: (string)[],"hats"?: (string)[],"heads"?: (string)[],"id"?: never,"item_id"?: number | null,"layer": string,"path": string,"skins"?: (string)[],"w"?: number,"x"?: number,"y"?: number
                  }
                  Update: {
                    "created_at"?: string,"expressions"?: (string)[],"eye_colours"?: (string)[],"gender"?: string,"h"?: number,"hair_colours"?: (string)[],"hats"?: (string)[],"heads"?: (string)[],"id"?: never,"item_id"?: number | null,"layer"?: string,"path"?: string,"skins"?: (string)[],"w"?: number,"x"?: number,"y"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "item_art_item_id_fkey"
      columns: ["item_id"]
isOneToOne: false
      referencedRelation: "items"
      referencedColumns: ["id"]
    }
                  ]
                },"item_bundles": {
                  Row: {
                    "code": string,"created_at": string,"given_at": string | null,"id": number,"name": string,"owner_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "code"?: string,"created_at"?: string,"given_at"?: string | null,"id"?: never,"name": string,"owner_id"?: string | null
                  }
                  Update: {
                    "code"?: string,"created_at"?: string,"given_at"?: string | null,"id"?: never,"name"?: string,"owner_id"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"items": {
                  Row: {
                    "active": boolean,"available_from": string | null,"available_until": string | null,"brand": string | null,"build": string | null,"bundle_id": number | null,"covers_hair": boolean,"created_at": string,"description": string | null,"gender": string | null,"hat_type": string | null,"head": string | null,"id": number,"limited": boolean,"long_sleeves": boolean,"name": string,"price_coins": number | null,"rarity": string,"slot": string,"slug": string,"sort": number,"source": string,"stock": number | null,"updated_at": string,"item_on_sale": boolean | null
                  }
                  ComputedFields: "item_on_sale"
                  Insert: {
                    "active"?: boolean,"available_from"?: string | null,"available_until"?: string | null,"brand"?: string | null,"build"?: string | null,"bundle_id"?: number | null,"covers_hair"?: boolean,"created_at"?: string,"description"?: string | null,"gender"?: string | null,"hat_type"?: string | null,"head"?: string | null,"id"?: never,"limited"?: boolean,"long_sleeves"?: boolean,"name": string,"price_coins"?: number | null,"rarity"?: string,"slot": string,"slug": string,"sort"?: number,"source"?: string,"stock"?: number | null,"updated_at"?: string
                  }
                  Update: {
                    "active"?: boolean,"available_from"?: string | null,"available_until"?: string | null,"brand"?: string | null,"build"?: string | null,"bundle_id"?: number | null,"covers_hair"?: boolean,"created_at"?: string,"description"?: string | null,"gender"?: string | null,"hat_type"?: string | null,"head"?: string | null,"id"?: never,"limited"?: boolean,"long_sleeves"?: boolean,"name"?: string,"price_coins"?: number | null,"rarity"?: string,"slot"?: string,"slug"?: string,"sort"?: number,"source"?: string,"stock"?: number | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "items_bundle_id_fkey"
      columns: ["bundle_id"]
isOneToOne: false
      referencedRelation: "item_bundles"
      referencedColumns: ["id"]
    }
                  ]
                },"launch_waitlist": {
                  Row: {
                    "club_ids": (number)[],"consent_at": string,"created_at": string,"email": string,"home_area_id": number | null,"id": number,"joined_at": string | null,"source": string | null,"updated_at": string,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "club_ids"?: (number)[],"consent_at": string,"created_at"?: string,"email": string,"home_area_id"?: number | null,"id"?: never,"joined_at"?: string | null,"source"?: string | null,"updated_at"?: string,"user_id"?: string | null
                  }
                  Update: {
                    "club_ids"?: (number)[],"consent_at"?: string,"created_at"?: string,"email"?: string,"home_area_id"?: number | null,"id"?: never,"joined_at"?: string | null,"source"?: string | null,"updated_at"?: string,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "launch_waitlist_home_area_id_fkey"
      columns: ["home_area_id"]
isOneToOne: false
      referencedRelation: "areas"
      referencedColumns: ["id"]
    }
                  ]
                },"league_cities": {
                  Row: {
                    "area_id": number,"open": boolean,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "area_id": number,"open"?: boolean,"updated_at"?: string
                  }
                  Update: {
                    "area_id"?: number,"open"?: boolean,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "league_cities_area_id_fkey"
      columns: ["area_id"]
isOneToOne: true
      referencedRelation: "areas"
      referencedColumns: ["id"]
    }
                  ]
                },"league_crews": {
                  Row: {
                    "crew_id": number,"entered_at": string,"entered_by": string | null,"league_id": number,"place": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "crew_id": number,"entered_at"?: string,"entered_by"?: string | null,"league_id": number,"place"?: number | null
                  }
                  Update: {
                    "crew_id"?: number,"entered_at"?: string,"entered_by"?: string | null,"league_id"?: number,"place"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "league_crews_crew_id_fkey"
      columns: ["crew_id"]
isOneToOne: false
      referencedRelation: "crews"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "league_crews_league_id_fkey"
      columns: ["league_id"]
isOneToOne: false
      referencedRelation: "leagues"
      referencedColumns: ["id"]
    }
                  ]
                },"league_pairs": {
                  Row: {
                    "crew_id": number,"id": number,"league_id": number,"no": number,"p1": string | null,"p2": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "crew_id": number,"id"?: never,"league_id": number,"no": number,"p1"?: string | null,"p2"?: string | null
                  }
                  Update: {
                    "crew_id"?: number,"id"?: never,"league_id"?: number,"no"?: number,"p1"?: string | null,"p2"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "league_pairs_league_id_crew_id_fkey"
      columns: ["league_id","crew_id"]
isOneToOne: false
      referencedRelation: "league_crews"
      referencedColumns: ["league_id","crew_id"]
    }
                  ]
                },"leagues": {
                  Row: {
                    "area_id": number,"created_at": string,"ends_on": string | null,"finished_at": string | null,"id": number,"starts_on": string | null,"status": string,"test": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "area_id": number,"created_at"?: string,"ends_on"?: string | null,"finished_at"?: string | null,"id"?: never,"starts_on"?: string | null,"status"?: string,"test"?: boolean
                  }
                  Update: {
                    "area_id"?: number,"created_at"?: string,"ends_on"?: string | null,"finished_at"?: string | null,"id"?: never,"starts_on"?: string | null,"status"?: string,"test"?: boolean
                  }
                  Relationships: [
                    {
      foreignKeyName: "leagues_area_id_fkey"
      columns: ["area_id"]
isOneToOne: false
      referencedRelation: "areas"
      referencedColumns: ["id"]
    }
                  ]
                },"level_items": {
                  Row: {
                    "item_id": number,"level": number
                  }
                  ComputedFields: never
                  Insert: {
                    "item_id": number,"level": number
                  }
                  Update: {
                    "item_id"?: number,"level"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "level_items_item_id_fkey"
      columns: ["item_id"]
isOneToOne: false
      referencedRelation: "items"
      referencedColumns: ["id"]
    }
                  ]
                },"level_rewards": {
                  Row: {
                    "active": boolean,"created_at": string,"level": number,"reward_id": number
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"created_at"?: string,"level": number,"reward_id": number
                  }
                  Update: {
                    "active"?: boolean,"created_at"?: string,"level"?: number,"reward_id"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "level_rewards_level_fkey"
      columns: ["level"]
isOneToOne: true
      referencedRelation: "levels"
      referencedColumns: ["level"]
    },{
      foreignKeyName: "level_rewards_level_fkey"
      columns: ["level"]
isOneToOne: true
      referencedRelation: "my_progress"
      referencedColumns: ["next_level"]
    },{
      foreignKeyName: "level_rewards_reward_id_fkey"
      columns: ["reward_id"]
isOneToOne: false
      referencedRelation: "reward_code_report"
      referencedColumns: ["reward_id"]
    },{
      foreignKeyName: "level_rewards_reward_id_fkey"
      columns: ["reward_id"]
isOneToOne: false
      referencedRelation: "reward_stock"
      referencedColumns: ["reward_id"]
    },{
      foreignKeyName: "level_rewards_reward_id_fkey"
      columns: ["reward_id"]
isOneToOne: false
      referencedRelation: "rewards"
      referencedColumns: ["id"]
    }
                  ]
                },"levels": {
                  Row: {
                    "coins": number,"level": number,"title": string | null,"xp_required": number
                  }
                  ComputedFields: never
                  Insert: {
                    "coins"?: number,"level": number,"title"?: string | null,"xp_required": number
                  }
                  Update: {
                    "coins"?: number,"level"?: number,"title"?: string | null,"xp_required"?: number
                  }
                  Relationships: [
                    
                  ]
                },"match_players": {
                  Row: {
                    "answer": string | null,"guest": boolean,"match_id": string,"side": string,"slot": number,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "answer"?: string | null,"guest"?: boolean,"match_id": string,"side": string,"slot": number,"user_id"?: string | null
                  }
                  Update: {
                    "answer"?: string | null,"guest"?: boolean,"match_id"?: string,"side"?: string,"slot"?: number,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "match_players_match_id_fkey"
      columns: ["match_id"]
isOneToOne: false
      referencedRelation: "matches"
      referencedColumns: ["id"]
    }
                  ]
                },"matches": {
                  Row: {
                    "asked_score_at": string | null,"booked_at": string | null,"booked_by": string | null,"booking_url": string | null,"club_id": number | null,"confirmed_at": string | null,"confirmed_by": string | null,"created_at": string,"crew_a": number,"crew_b": number,"finished": boolean | null,"game_id": string | null,"guest_code": string | null,"id": string,"kind": string,"last_call_at": string | null,"league_id": number | null,"nudged_at": string | null,"off_reason": string | null,"offered_a": string | null,"offered_b": string | null,"pair_a": number | null,"pair_b": number | null,"scanned_at": string | null,"scanned_by": string | null,"scored_at": string | null,"scored_by": string | null,"scored_side": string | null,"sets": Json | null,"started_by": string | null,"starts_at": string | null,"status": string,"suggested_by": string | null,"tomorrow_at": string | null,"updated_at": string,"walkover": string | null,"winner": string | null,"match_confirmers": (string)[] | null,"match_needs_scan": boolean | null
                  }
                  ComputedFields: "match_confirmers" | "match_needs_scan"
                  Insert: {
                    "asked_score_at"?: string | null,"booked_at"?: string | null,"booked_by"?: string | null,"booking_url"?: string | null,"club_id"?: number | null,"confirmed_at"?: string | null,"confirmed_by"?: string | null,"created_at"?: string,"crew_a": number,"crew_b": number,"finished"?: boolean | null,"game_id"?: string | null,"guest_code"?: string | null,"id"?: string,"kind": string,"last_call_at"?: string | null,"league_id"?: number | null,"nudged_at"?: string | null,"off_reason"?: string | null,"offered_a"?: string | null,"offered_b"?: string | null,"pair_a"?: number | null,"pair_b"?: number | null,"scanned_at"?: string | null,"scanned_by"?: string | null,"scored_at"?: string | null,"scored_by"?: string | null,"scored_side"?: string | null,"sets"?: Json | null,"started_by"?: string | null,"starts_at"?: string | null,"status"?: string,"suggested_by"?: string | null,"tomorrow_at"?: string | null,"updated_at"?: string,"walkover"?: string | null,"winner"?: string | null
                  }
                  Update: {
                    "asked_score_at"?: string | null,"booked_at"?: string | null,"booked_by"?: string | null,"booking_url"?: string | null,"club_id"?: number | null,"confirmed_at"?: string | null,"confirmed_by"?: string | null,"created_at"?: string,"crew_a"?: number,"crew_b"?: number,"finished"?: boolean | null,"game_id"?: string | null,"guest_code"?: string | null,"id"?: string,"kind"?: string,"last_call_at"?: string | null,"league_id"?: number | null,"nudged_at"?: string | null,"off_reason"?: string | null,"offered_a"?: string | null,"offered_b"?: string | null,"pair_a"?: number | null,"pair_b"?: number | null,"scanned_at"?: string | null,"scanned_by"?: string | null,"scored_at"?: string | null,"scored_by"?: string | null,"scored_side"?: string | null,"sets"?: Json | null,"started_by"?: string | null,"starts_at"?: string | null,"status"?: string,"suggested_by"?: string | null,"tomorrow_at"?: string | null,"updated_at"?: string,"walkover"?: string | null,"winner"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "matches_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "club_map_pins"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "matches_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "clubs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "matches_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "waitlist_report"
      referencedColumns: ["club_id"]
    },{
      foreignKeyName: "matches_crew_a_fkey"
      columns: ["crew_a"]
isOneToOne: false
      referencedRelation: "crews"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "matches_crew_b_fkey"
      columns: ["crew_b"]
isOneToOne: false
      referencedRelation: "crews"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "matches_game_id_fkey"
      columns: ["game_id"]
isOneToOne: true
      referencedRelation: "games"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "matches_league_fk"
      columns: ["league_id"]
isOneToOne: false
      referencedRelation: "leagues"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "matches_pair_a_fk"
      columns: ["pair_a"]
isOneToOne: false
      referencedRelation: "league_pairs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "matches_pair_b_fk"
      columns: ["pair_b"]
isOneToOne: false
      referencedRelation: "league_pairs"
      referencedColumns: ["id"]
    }
                  ]
                },"name_words": {
                  Row: {
                    "created_at": string,"kind": string,"word": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"kind": string,"word": string
                  }
                  Update: {
                    "created_at"?: string,"kind"?: string,"word"?: string
                  }
                  Relationships: [
                    
                  ]
                },"phone_verifications": {
                  Row: {
                    "phone_hash": string,"user_id": string,"verified_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "phone_hash": string,"user_id": string,"verified_at"?: string
                  }
                  Update: {
                    "phone_hash"?: string,"user_id"?: string,"verified_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"player_details": {
                  Row: {
                    "gender": string | null,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "gender"?: string | null,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "gender"?: string | null,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"player_items": {
                  Row: {
                    "acquired_at": string,"how": string,"item_id": number,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "acquired_at"?: string,"how": string,"item_id": number,"user_id": string
                  }
                  Update: {
                    "acquired_at"?: string,"how"?: string,"item_id"?: number,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "player_items_item_id_fkey"
      columns: ["item_id"]
isOneToOne: false
      referencedRelation: "items"
      referencedColumns: ["id"]
    }
                  ]
                },"player_looks": {
                  Row: {
                    "avatar_path": string | null,"body_item_id": number,"expression": string,"eye_colour": string,"hair_colour": string,"head_path": string | null,"skin": string,"updated_at": string,"user_id": string,"worn": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "avatar_path"?: string | null,"body_item_id": number,"expression"?: string,"eye_colour": string,"hair_colour": string,"head_path"?: string | null,"skin": string,"updated_at"?: string,"user_id": string,"worn"?: NonNullable<Json>
                  }
                  Update: {
                    "avatar_path"?: string | null,"body_item_id"?: number,"expression"?: string,"eye_colour"?: string,"hair_colour"?: string,"head_path"?: string | null,"skin"?: string,"updated_at"?: string,"user_id"?: string,"worn"?: NonNullable<Json>
                  }
                  Relationships: [
                    {
      foreignKeyName: "player_looks_body_item_id_fkey"
      columns: ["body_item_id"]
isOneToOne: false
      referencedRelation: "items"
      referencedColumns: ["id"]
    }
                  ]
                },"player_notifications": {
                  Row: {
                    "club_id": number | null,"created_at": string,"extra": Json | null,"held_reward_id": number | null,"id": number,"kind": string,"pushed_at": string | null,"read_at": string | null,"stage": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "club_id"?: number | null,"created_at"?: string,"extra"?: Json | null,"held_reward_id"?: number | null,"id"?: never,"kind": string,"pushed_at"?: string | null,"read_at"?: string | null,"stage"?: string | null,"user_id": string
                  }
                  Update: {
                    "club_id"?: number | null,"created_at"?: string,"extra"?: Json | null,"held_reward_id"?: number | null,"id"?: never,"kind"?: string,"pushed_at"?: string | null,"read_at"?: string | null,"stage"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "player_notifications_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "club_map_pins"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "player_notifications_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "clubs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "player_notifications_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "waitlist_report"
      referencedColumns: ["club_id"]
    },{
      foreignKeyName: "player_notifications_held_reward_id_fkey"
      columns: ["held_reward_id"]
isOneToOne: false
      referencedRelation: "held_rewards"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "player_notifications_held_reward_id_fkey"
      columns: ["held_reward_id"]
isOneToOne: false
      referencedRelation: "my_held_rewards"
      referencedColumns: ["id"]
    }
                  ]
                },"player_preferences": {
                  Row: {
                    "answered_at": string | null,"court_preference": string | null,"heard_from": string | null,"play_frequency": string | null,"play_level": string | null,"skipped_at": string | null,"travel_miles": number | null,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "answered_at"?: string | null,"court_preference"?: string | null,"heard_from"?: string | null,"play_frequency"?: string | null,"play_level"?: string | null,"skipped_at"?: string | null,"travel_miles"?: number | null,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "answered_at"?: string | null,"court_preference"?: string | null,"heard_from"?: string | null,"play_frequency"?: string | null,"play_level"?: string | null,"skipped_at"?: string | null,"travel_miles"?: number | null,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"player_progress": {
                  Row: {
                    "coins": number,"level": number,"updated_at": string,"user_id": string,"xp": number
                  }
                  ComputedFields: never
                  Insert: {
                    "coins"?: number,"level"?: number,"updated_at"?: string,"user_id": string,"xp"?: number
                  }
                  Update: {
                    "coins"?: number,"level"?: number,"updated_at"?: string,"user_id"?: string,"xp"?: number
                  }
                  Relationships: [
                    
                  ]
                },"pro_events": {
                  Row: {
                    "created_at": string,"event_id": string,"id": number,"kind": string,"payload": NonNullable<Json>,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"event_id": string,"id"?: never,"kind": string,"payload": NonNullable<Json>,"user_id"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"event_id"?: string,"id"?: never,"kind"?: string,"payload"?: NonNullable<Json>,"user_id"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"pro_memberships": {
                  Row: {
                    "expires_at": string | null,"last_event_id": string | null,"paid_since": string | null,"period": string | null,"product_id": string | null,"referral_code": string | null,"source": string,"started_at": string,"status": string,"updated_at": string,"user_id": string,"will_renew": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "expires_at"?: string | null,"last_event_id"?: string | null,"paid_since"?: string | null,"period"?: string | null,"product_id"?: string | null,"referral_code"?: string | null,"source": string,"started_at"?: string,"status": string,"updated_at"?: string,"user_id": string,"will_renew"?: boolean
                  }
                  Update: {
                    "expires_at"?: string | null,"last_event_id"?: string | null,"paid_since"?: string | null,"period"?: string | null,"product_id"?: string | null,"referral_code"?: string | null,"source"?: string,"started_at"?: string,"status"?: string,"updated_at"?: string,"user_id"?: string,"will_renew"?: boolean
                  }
                  Relationships: [
                    
                  ]
                },"profile_showcase": {
                  Row: {
                    "badge_id": number,"slot": number,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "badge_id": number,"slot": number,"user_id": string
                  }
                  Update: {
                    "badge_id"?: number,"slot"?: number,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "profile_showcase_badge_id_fkey"
      columns: ["badge_id"]
isOneToOne: false
      referencedRelation: "badges"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "avatar_path": string | null,"bio": string | null,"created_at": string,"display_name": string | null,"handle": string | null,"held_at": string | null,"held_reason": string | null,"home_area_id": number | null,"home_area_set_at": string | null,"home_club_id": number | null,"home_club_set_at": string | null,"id": string,"invited_by": string | null,"is_public": boolean,"phone_verified_at": string | null,"public_hidden_at": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "avatar_path"?: string | null,"bio"?: string | null,"created_at"?: string,"display_name"?: string | null,"handle"?: string | null,"held_at"?: string | null,"held_reason"?: string | null,"home_area_id"?: number | null,"home_area_set_at"?: string | null,"home_club_id"?: number | null,"home_club_set_at"?: string | null,"id": string,"invited_by"?: string | null,"is_public"?: boolean,"phone_verified_at"?: string | null,"public_hidden_at"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "avatar_path"?: string | null,"bio"?: string | null,"created_at"?: string,"display_name"?: string | null,"handle"?: string | null,"held_at"?: string | null,"held_reason"?: string | null,"home_area_id"?: number | null,"home_area_set_at"?: string | null,"home_club_id"?: number | null,"home_club_set_at"?: string | null,"id"?: string,"invited_by"?: string | null,"is_public"?: boolean,"phone_verified_at"?: string | null,"public_hidden_at"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "profiles_home_area_fk"
      columns: ["home_area_id"]
isOneToOne: false
      referencedRelation: "areas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "profiles_home_club_id_fkey"
      columns: ["home_club_id"]
isOneToOne: false
      referencedRelation: "club_map_pins"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "profiles_home_club_id_fkey"
      columns: ["home_club_id"]
isOneToOne: false
      referencedRelation: "clubs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "profiles_home_club_id_fkey"
      columns: ["home_club_id"]
isOneToOne: false
      referencedRelation: "waitlist_report"
      referencedColumns: ["club_id"]
    }
                  ]
                },"push_prefs": {
                  Row: {
                    "crew": boolean,"crown": boolean,"events": boolean,"friends": boolean,"games": boolean,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "crew"?: boolean,"crown"?: boolean,"events"?: boolean,"friends"?: boolean,"games"?: boolean,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "crew"?: boolean,"crown"?: boolean,"events"?: boolean,"friends"?: boolean,"games"?: boolean,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"push_tokens": {
                  Row: {
                    "created_at": string,"platform": string,"token": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"platform": string,"token": string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"platform"?: string,"token"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"quest_clubs": {
                  Row: {
                    "club_id": number,"quest_id": number
                  }
                  ComputedFields: never
                  Insert: {
                    "club_id": number,"quest_id": number
                  }
                  Update: {
                    "club_id"?: number,"quest_id"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "quest_clubs_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "club_map_pins"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "quest_clubs_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "clubs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "quest_clubs_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "waitlist_report"
      referencedColumns: ["club_id"]
    },{
      foreignKeyName: "quest_clubs_quest_id_fkey"
      columns: ["quest_id"]
isOneToOne: false
      referencedRelation: "my_quests"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "quest_clubs_quest_id_fkey"
      columns: ["quest_id"]
isOneToOne: false
      referencedRelation: "quests"
      referencedColumns: ["id"]
    }
                  ]
                },"quest_progress": {
                  Row: {
                    "completed_at": string | null,"goal": number | null,"progress": number,"quest_id": number,"reward_result": string | null,"tier": Database["public"]['Enums']["badge_tier"] | null,"tier_at": string | null,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "completed_at"?: string | null,"goal"?: number | null,"progress"?: number,"quest_id": number,"reward_result"?: string | null,"tier"?: Database["public"]['Enums']["badge_tier"] | null,"tier_at"?: string | null,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "completed_at"?: string | null,"goal"?: number | null,"progress"?: number,"quest_id"?: number,"reward_result"?: string | null,"tier"?: Database["public"]['Enums']["badge_tier"] | null,"tier_at"?: string | null,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "quest_progress_quest_id_fkey"
      columns: ["quest_id"]
isOneToOne: false
      referencedRelation: "my_quests"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "quest_progress_quest_id_fkey"
      columns: ["quest_id"]
isOneToOne: false
      referencedRelation: "quests"
      referencedColumns: ["id"]
    }
                  ]
                },"quests": {
                  Row: {
                    "audience": string,"badge_id": number | null,"cadence": Database["public"]['Enums']["quest_cadence"],"category": string | null,"coin_style": string,"coins": number | null,"created_at": string,"description": string | null,"ends_at": string | null,"featured_by": string | null,"featured_colour": string | null,"id": number,"only_scans_in_window": boolean,"prize_item_id": number | null,"pro_only": boolean,"published": boolean,"reward_id": number | null,"rule": NonNullable<Json>,"slug": string,"sort_order": number,"starts_at": string | null,"target": number,"tier_targets": (number)[] | null,"title": string,"updated_at": string,"xp": number | null,"quest_is_live": boolean | null,"quest_xp": number | null
                  }
                  ComputedFields: "quest_is_live" | "quest_xp"
                  Insert: {
                    "audience"?: string,"badge_id"?: number | null,"cadence"?: Database["public"]['Enums']["quest_cadence"],"category"?: string | null,"coin_style"?: string,"coins"?: number | null,"created_at"?: string,"description"?: string | null,"ends_at"?: string | null,"featured_by"?: string | null,"featured_colour"?: string | null,"id"?: never,"only_scans_in_window"?: boolean,"prize_item_id"?: number | null,"pro_only"?: boolean,"published"?: boolean,"reward_id"?: number | null,"rule"?: NonNullable<Json>,"slug": string,"sort_order"?: number,"starts_at"?: string | null,"target": number,"tier_targets"?: (number)[] | null,"title": string,"updated_at"?: string,"xp"?: number | null
                  }
                  Update: {
                    "audience"?: string,"badge_id"?: number | null,"cadence"?: Database["public"]['Enums']["quest_cadence"],"category"?: string | null,"coin_style"?: string,"coins"?: number | null,"created_at"?: string,"description"?: string | null,"ends_at"?: string | null,"featured_by"?: string | null,"featured_colour"?: string | null,"id"?: never,"only_scans_in_window"?: boolean,"prize_item_id"?: number | null,"pro_only"?: boolean,"published"?: boolean,"reward_id"?: number | null,"rule"?: NonNullable<Json>,"slug"?: string,"sort_order"?: number,"starts_at"?: string | null,"target"?: number,"tier_targets"?: (number)[] | null,"title"?: string,"updated_at"?: string,"xp"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "quests_badge_id_fkey"
      columns: ["badge_id"]
isOneToOne: false
      referencedRelation: "badges"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "quests_prize_item_id_fkey"
      columns: ["prize_item_id"]
isOneToOne: false
      referencedRelation: "items"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "quests_reward_id_fkey"
      columns: ["reward_id"]
isOneToOne: false
      referencedRelation: "reward_code_report"
      referencedColumns: ["reward_id"]
    },{
      foreignKeyName: "quests_reward_id_fkey"
      columns: ["reward_id"]
isOneToOne: false
      referencedRelation: "reward_stock"
      referencedColumns: ["reward_id"]
    },{
      foreignKeyName: "quests_reward_id_fkey"
      columns: ["reward_id"]
isOneToOne: false
      referencedRelation: "rewards"
      referencedColumns: ["id"]
    }
                  ]
                },"reports": {
                  Row: {
                    "created_at": string,"decided_at": string | null,"decided_by": string | null,"id": number,"note": string | null,"profile_id": string | null,"reason": string,"reporter_id": string,"review_id": number | null,"status": string,"target_type": Database["public"]['Enums']["report_target"]
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"id"?: never,"note"?: string | null,"profile_id"?: string | null,"reason": string,"reporter_id": string,"review_id"?: number | null,"status"?: string,"target_type": Database["public"]['Enums']["report_target"]
                  }
                  Update: {
                    "created_at"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"id"?: never,"note"?: string | null,"profile_id"?: string | null,"reason"?: string,"reporter_id"?: string,"review_id"?: number | null,"status"?: string,"target_type"?: Database["public"]['Enums']["report_target"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "reports_review_id_fkey"
      columns: ["review_id"]
isOneToOne: false
      referencedRelation: "club_reviews"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reports_review_id_fkey"
      columns: ["review_id"]
isOneToOne: false
      referencedRelation: "reviews"
      referencedColumns: ["id"]
    }
                  ]
                },"retailers": {
                  Row: {
                    "active": boolean,"created_at": string,"id": number,"logo_path": string | null,"name": string,"website_url": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"created_at"?: string,"id"?: never,"logo_path"?: string | null,"name": string,"website_url"?: string | null
                  }
                  Update: {
                    "active"?: boolean,"created_at"?: string,"id"?: never,"logo_path"?: string | null,"name"?: string,"website_url"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"review_replies": {
                  Row: {
                    "body": string,"club_id": number,"created_at": string,"hold_reason": string | null,"moderated_at": string | null,"moderated_by": string | null,"removed_reason": string | null,"review_id": number,"status": Database["public"]['Enums']["content_status"],"updated_at": string,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"club_id": number,"created_at"?: string,"hold_reason"?: string | null,"moderated_at"?: string | null,"moderated_by"?: string | null,"removed_reason"?: string | null,"review_id": number,"status"?: Database["public"]['Enums']["content_status"],"updated_at"?: string,"user_id"?: string | null
                  }
                  Update: {
                    "body"?: string,"club_id"?: number,"created_at"?: string,"hold_reason"?: string | null,"moderated_at"?: string | null,"moderated_by"?: string | null,"removed_reason"?: string | null,"review_id"?: number,"status"?: Database["public"]['Enums']["content_status"],"updated_at"?: string,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "review_replies_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "club_map_pins"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "review_replies_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "clubs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "review_replies_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "waitlist_report"
      referencedColumns: ["club_id"]
    },{
      foreignKeyName: "review_replies_review_id_fkey"
      columns: ["review_id"]
isOneToOne: true
      referencedRelation: "club_reviews"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "review_replies_review_id_fkey"
      columns: ["review_id"]
isOneToOne: true
      referencedRelation: "reviews"
      referencedColumns: ["id"]
    }
                  ]
                },"reviews": {
                  Row: {
                    "atmosphere": number | null,"body": string | null,"club_id": number,"courts": number | null,"created_at": string,"facilities": number | null,"hold_reason": string | null,"id": number,"moderated_at": string | null,"moderated_by": string | null,"overall": number,"played_month": string | null,"removed_reason": string | null,"status": Database["public"]['Enums']["content_status"],"updated_at": string,"user_id": string,"value": number | null,"verified_visit": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "atmosphere"?: number | null,"body"?: string | null,"club_id": number,"courts"?: number | null,"created_at"?: string,"facilities"?: number | null,"hold_reason"?: string | null,"id"?: never,"moderated_at"?: string | null,"moderated_by"?: string | null,"overall": number,"played_month"?: string | null,"removed_reason"?: string | null,"status"?: Database["public"]['Enums']["content_status"],"updated_at"?: string,"user_id": string,"value"?: number | null,"verified_visit"?: boolean
                  }
                  Update: {
                    "atmosphere"?: number | null,"body"?: string | null,"club_id"?: number,"courts"?: number | null,"created_at"?: string,"facilities"?: number | null,"hold_reason"?: string | null,"id"?: never,"moderated_at"?: string | null,"moderated_by"?: string | null,"overall"?: number,"played_month"?: string | null,"removed_reason"?: string | null,"status"?: Database["public"]['Enums']["content_status"],"updated_at"?: string,"user_id"?: string,"value"?: number | null,"verified_visit"?: boolean
                  }
                  Relationships: [
                    {
      foreignKeyName: "reviews_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "club_map_pins"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reviews_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "clubs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reviews_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "waitlist_report"
      referencedColumns: ["club_id"]
    }
                  ]
                },"reward_codes": {
                  Row: {
                    "assigned_at": string | null,"assigned_to": string | null,"code": string,"expires_at": string | null,"id": number,"reward_id": number,"source": string,"used_at": string | null,"used_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "assigned_at"?: string | null,"assigned_to"?: string | null,"code": string,"expires_at"?: string | null,"id"?: never,"reward_id": number,"source"?: string,"used_at"?: string | null,"used_by"?: string | null
                  }
                  Update: {
                    "assigned_at"?: string | null,"assigned_to"?: string | null,"code"?: string,"expires_at"?: string | null,"id"?: never,"reward_id"?: number,"source"?: string,"used_at"?: string | null,"used_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "reward_codes_reward_id_fkey"
      columns: ["reward_id"]
isOneToOne: false
      referencedRelation: "reward_code_report"
      referencedColumns: ["reward_id"]
    },{
      foreignKeyName: "reward_codes_reward_id_fkey"
      columns: ["reward_id"]
isOneToOne: false
      referencedRelation: "reward_stock"
      referencedColumns: ["reward_id"]
    },{
      foreignKeyName: "reward_codes_reward_id_fkey"
      columns: ["reward_id"]
isOneToOne: false
      referencedRelation: "rewards"
      referencedColumns: ["id"]
    }
                  ]
                },"reward_shipments": {
                  Row: {
                    "address_at": string | null,"address_line1": string | null,"address_line2": string | null,"created_at": string,"full_name": string | null,"id": number,"postcode": string | null,"reward_id": number,"shipped_at": string | null,"status": string,"town": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "address_at"?: string | null,"address_line1"?: string | null,"address_line2"?: string | null,"created_at"?: string,"full_name"?: string | null,"id"?: never,"postcode"?: string | null,"reward_id": number,"shipped_at"?: string | null,"status"?: string,"town"?: string | null,"user_id": string
                  }
                  Update: {
                    "address_at"?: string | null,"address_line1"?: string | null,"address_line2"?: string | null,"created_at"?: string,"full_name"?: string | null,"id"?: never,"postcode"?: string | null,"reward_id"?: number,"shipped_at"?: string | null,"status"?: string,"town"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "reward_shipments_reward_id_fkey"
      columns: ["reward_id"]
isOneToOne: false
      referencedRelation: "reward_code_report"
      referencedColumns: ["reward_id"]
    },{
      foreignKeyName: "reward_shipments_reward_id_fkey"
      columns: ["reward_id"]
isOneToOne: false
      referencedRelation: "reward_stock"
      referencedColumns: ["reward_id"]
    },{
      foreignKeyName: "reward_shipments_reward_id_fkey"
      columns: ["reward_id"]
isOneToOne: false
      referencedRelation: "rewards"
      referencedColumns: ["id"]
    }
                  ]
                },"rewards": {
                  Row: {
                    "active": boolean,"code_days": number | null,"coin_price": number | null,"created_at": string,"details": string | null,"expires_at": string | null,"id": number,"kind": string,"pro_only": boolean,"retailer_id": number,"terms": string | null,"title": string,"value_pence": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"code_days"?: number | null,"coin_price"?: number | null,"created_at"?: string,"details"?: string | null,"expires_at"?: string | null,"id"?: never,"kind"?: string,"pro_only"?: boolean,"retailer_id": number,"terms"?: string | null,"title": string,"value_pence"?: number | null
                  }
                  Update: {
                    "active"?: boolean,"code_days"?: number | null,"coin_price"?: number | null,"created_at"?: string,"details"?: string | null,"expires_at"?: string | null,"id"?: never,"kind"?: string,"pro_only"?: boolean,"retailer_id"?: number,"terms"?: string | null,"title"?: string,"value_pence"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "rewards_retailer_id_fkey"
      columns: ["retailer_id"]
isOneToOne: false
      referencedRelation: "retailers"
      referencedColumns: ["id"]
    }
                  ]
                },"scan_reminders": {
                  Row: {
                    "ref": string,"sent_at": string,"stage": string,"starts_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "ref": string,"sent_at"?: string,"stage": string,"starts_at": string
                  }
                  Update: {
                    "ref"?: string,"sent_at"?: string,"stage"?: string,"starts_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"scan_requests": {
                  Row: {
                    "club_id": number,"created_at": string,"decided_at": string | null,"decided_by": string | null,"id": number,"reason": string,"short_code": string,"status": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "club_id": number,"created_at"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"id"?: never,"reason": string,"short_code": string,"status"?: string,"user_id": string
                  }
                  Update: {
                    "club_id"?: number,"created_at"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"id"?: never,"reason"?: string,"short_code"?: string,"status"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "scan_requests_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "club_map_pins"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "scan_requests_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "clubs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "scan_requests_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "waitlist_report"
      referencedColumns: ["club_id"]
    }
                  ]
                },"scans": {
                  Row: {
                    "accuracy_m": number | null,"club_id": number,"confirmed_by": string | null,"distance_m": number | null,"flag_reason": string | null,"flagged": boolean,"id": number,"method": Database["public"]['Enums']["scan_method"],"scan_day": string,"scanned_at": string,"sent_late_at": string | null,"user_id": string,"crew_scan_xp": number | null
                  }
                  ComputedFields: "crew_scan_xp"
                  Insert: {
                    "accuracy_m"?: number | null,"club_id": number,"confirmed_by"?: string | null,"distance_m"?: number | null,"flag_reason"?: string | null,"flagged"?: boolean,"id"?: never,"method": Database["public"]['Enums']["scan_method"],"scan_day"?: string,"scanned_at"?: string,"sent_late_at"?: string | null,"user_id": string
                  }
                  Update: {
                    "accuracy_m"?: number | null,"club_id"?: number,"confirmed_by"?: string | null,"distance_m"?: number | null,"flag_reason"?: string | null,"flagged"?: boolean,"id"?: never,"method"?: Database["public"]['Enums']["scan_method"],"scan_day"?: string,"scanned_at"?: string,"sent_late_at"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "scans_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "club_map_pins"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "scans_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "clubs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "scans_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "waitlist_report"
      referencedColumns: ["club_id"]
    }
                  ]
                },"season_coins": {
                  Row: {
                    "area_id": number | null,"id": number,"kind": string,"season": string,"tier": Database["public"]['Enums']["badge_tier"],"title": string,"user_id": string,"value": number,"won_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "area_id"?: number | null,"id"?: never,"kind": string,"season": string,"tier": Database["public"]['Enums']["badge_tier"],"title": string,"user_id": string,"value": number,"won_at"?: string
                  }
                  Update: {
                    "area_id"?: number | null,"id"?: never,"kind"?: string,"season"?: string,"tier"?: Database["public"]['Enums']["badge_tier"],"title"?: string,"user_id"?: string,"value"?: number,"won_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "season_coins_area_id_fkey"
      columns: ["area_id"]
isOneToOne: false
      referencedRelation: "areas"
      referencedColumns: ["id"]
    }
                  ]
                },"season_intros": {
                  Row: {
                    "seen_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "seen_at"?: string,"user_id": string
                  }
                  Update: {
                    "seen_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"season_players": {
                  Row: {
                    "country": string | null,"county_id": number | null,"new_clubs": number,"points": number,"reached_at": string | null,"season": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "country"?: string | null,"county_id"?: number | null,"new_clubs"?: number,"points"?: number,"reached_at"?: string | null,"season": string,"user_id": string
                  }
                  Update: {
                    "country"?: string | null,"county_id"?: number | null,"new_clubs"?: number,"points"?: number,"reached_at"?: string | null,"season"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "season_players_county_id_fkey"
      columns: ["county_id"]
isOneToOne: false
      referencedRelation: "areas"
      referencedColumns: ["id"]
    }
                  ]
                },"season_results": {
                  Row: {
                    "app_rank": number | null,"county_id": number | null,"county_rank": number | null,"new_clubs": number,"points": number,"season": string,"seen_at": string | null,"shop_coins": number,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "app_rank"?: number | null,"county_id"?: number | null,"county_rank"?: number | null,"new_clubs": number,"points": number,"season": string,"seen_at"?: string | null,"shop_coins"?: number,"user_id": string
                  }
                  Update: {
                    "app_rank"?: number | null,"county_id"?: number | null,"county_rank"?: number | null,"new_clubs"?: number,"points"?: number,"season"?: string,"seen_at"?: string | null,"shop_coins"?: number,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "season_results_county_id_fkey"
      columns: ["county_id"]
isOneToOne: false
      referencedRelation: "areas"
      referencedColumns: ["id"]
    }
                  ]
                },"season_scans": {
                  Row: {
                    "at": string,"club_id": number,"kind": string,"points": number,"scan_id": number,"season": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "at": string,"club_id": number,"kind": string,"points": number,"scan_id": number,"season": string,"user_id": string
                  }
                  Update: {
                    "at"?: string,"club_id"?: number,"kind"?: string,"points"?: number,"scan_id"?: number,"season"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "season_scans_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "club_map_pins"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "season_scans_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "clubs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "season_scans_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "waitlist_report"
      referencedColumns: ["club_id"]
    },{
      foreignKeyName: "season_scans_scan_id_fkey"
      columns: ["scan_id"]
isOneToOne: true
      referencedRelation: "scans"
      referencedColumns: ["id"]
    }
                  ]
                },"season_tables": {
                  Row: {
                    "county_id": number,"season": string,"table_id": number
                  }
                  ComputedFields: never
                  Insert: {
                    "county_id": number,"season": string,"table_id": number
                  }
                  Update: {
                    "county_id"?: number,"season"?: string,"table_id"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "season_tables_county_id_fkey"
      columns: ["county_id"]
isOneToOne: false
      referencedRelation: "areas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "season_tables_table_id_fkey"
      columns: ["table_id"]
isOneToOne: false
      referencedRelation: "areas"
      referencedColumns: ["id"]
    }
                  ]
                },"seasons_closed": {
                  Row: {
                    "closed_at": string,"season": string
                  }
                  ComputedFields: never
                  Insert: {
                    "closed_at"?: string,"season": string
                  }
                  Update: {
                    "closed_at"?: string,"season"?: string
                  }
                  Relationships: [
                    
                  ]
                },"settings": {
                  Row: {
                    "description": string | null,"is_public": boolean,"key": string,"updated_at": string,"updated_by": string | null,"value": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "description"?: string | null,"is_public"?: boolean,"key": string,"updated_at"?: string,"updated_by"?: string | null,"value": NonNullable<Json>
                  }
                  Update: {
                    "description"?: string | null,"is_public"?: boolean,"key"?: string,"updated_at"?: string,"updated_by"?: string | null,"value"?: NonNullable<Json>
                  }
                  Relationships: [
                    
                  ]
                },"shop_brands": {
                  Row: {
                    "about": string | null,"active": boolean,"colour": string,"created_at": string,"headline": string | null,"id": number,"name": string,"slug": string,"sort": number
                  }
                  ComputedFields: never
                  Insert: {
                    "about"?: string | null,"active"?: boolean,"colour": string,"created_at"?: string,"headline"?: string | null,"id"?: never,"name": string,"slug": string,"sort"?: number
                  }
                  Update: {
                    "about"?: string | null,"active"?: boolean,"colour"?: string,"created_at"?: string,"headline"?: string | null,"id"?: never,"name"?: string,"slug"?: string,"sort"?: number
                  }
                  Relationships: [
                    
                  ]
                },"shop_featured": {
                  Row: {
                    "ends_at": string | null,"headline": string | null,"id": number,"item_id": number,"sort": number,"starts_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "ends_at"?: string | null,"headline"?: string | null,"id"?: never,"item_id": number,"sort"?: number,"starts_at"?: string | null
                  }
                  Update: {
                    "ends_at"?: string | null,"headline"?: string | null,"id"?: never,"item_id"?: number,"sort"?: number,"starts_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "shop_featured_item_id_fkey"
      columns: ["item_id"]
isOneToOne: false
      referencedRelation: "items"
      referencedColumns: ["id"]
    }
                  ]
                },"staff_roles": {
                  Row: {
                    "granted_at": string,"granted_by": string | null,"role": Database["public"]['Enums']["staff_role"],"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "granted_at"?: string,"granted_by"?: string | null,"role": Database["public"]['Enums']["staff_role"],"user_id": string
                  }
                  Update: {
                    "granted_at"?: string,"granted_by"?: string | null,"role"?: Database["public"]['Enums']["staff_role"],"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"starter_looks": {
                  Row: {
                    "active": boolean,"id": number,"look": NonNullable<Json>,"name": string,"sort": number
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"id"?: never,"look": NonNullable<Json>,"name": string,"sort"?: number
                  }
                  Update: {
                    "active"?: boolean,"id"?: never,"look"?: NonNullable<Json>,"name"?: string,"sort"?: number
                  }
                  Relationships: [
                    
                  ]
                },"suggested_opens": {
                  Row: {
                    "club_id": number,"day": string,"source": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "club_id": number,"day"?: string,"source": string,"user_id": string
                  }
                  Update: {
                    "club_id"?: number,"day"?: string,"source"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "suggested_opens_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "club_map_pins"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "suggested_opens_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "clubs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "suggested_opens_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "waitlist_report"
      referencedColumns: ["club_id"]
    }
                  ]
                },"usage_choices": {
                  Row: {
                    "answered_at": string,"follow": boolean,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "answered_at"?: string,"follow": boolean,"user_id": string
                  }
                  Update: {
                    "answered_at"?: string,"follow"?: boolean,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"usage_counts": {
                  Row: {
                    "club_id": number | null,"day": string,"kind": string,"n": number
                  }
                  ComputedFields: never
                  Insert: {
                    "club_id"?: number | null,"day"?: string,"kind": string,"n"?: number
                  }
                  Update: {
                    "club_id"?: number | null,"day"?: string,"kind"?: string,"n"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "usage_counts_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "club_map_pins"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "usage_counts_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "clubs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "usage_counts_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "waitlist_report"
      referencedColumns: ["club_id"]
    }
                  ]
                },"user_badges": {
                  Row: {
                    "badge_id": number,"earned_at": string,"quest_id": number | null,"tier": Database["public"]['Enums']["badge_tier"] | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "badge_id": number,"earned_at"?: string,"quest_id"?: number | null,"tier"?: Database["public"]['Enums']["badge_tier"] | null,"user_id": string
                  }
                  Update: {
                    "badge_id"?: number,"earned_at"?: string,"quest_id"?: number | null,"tier"?: Database["public"]['Enums']["badge_tier"] | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "user_badges_badge_id_fkey"
      columns: ["badge_id"]
isOneToOne: false
      referencedRelation: "badges"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "user_badges_quest_id_fkey"
      columns: ["quest_id"]
isOneToOne: false
      referencedRelation: "my_quests"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "user_badges_quest_id_fkey"
      columns: ["quest_id"]
isOneToOne: false
      referencedRelation: "quests"
      referencedColumns: ["id"]
    }
                  ]
                },"wishlist": {
                  Row: {
                    "added_at": string,"item_id": number,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "added_at"?: string,"item_id": number,"user_id": string
                  }
                  Update: {
                    "added_at"?: string,"item_id"?: number,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "wishlist_item_id_fkey"
      columns: ["item_id"]
isOneToOne: false
      referencedRelation: "items"
      referencedColumns: ["id"]
    }
                  ]
                },"xp_events": {
                  Row: {
                    "amount": number,"created_at": string,"id": number,"multiplier": number,"pro": boolean,"quest_id": number | null,"quest_step": number,"reason": string,"scan_id": number | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"created_at"?: string,"id"?: never,"multiplier"?: number,"pro"?: boolean,"quest_id"?: number | null,"quest_step"?: number,"reason": string,"scan_id"?: number | null,"user_id": string
                  }
                  Update: {
                    "amount"?: number,"created_at"?: string,"id"?: never,"multiplier"?: number,"pro"?: boolean,"quest_id"?: number | null,"quest_step"?: number,"reason"?: string,"scan_id"?: number | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "xp_events_quest_id_fkey"
      columns: ["quest_id"]
isOneToOne: false
      referencedRelation: "my_quests"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "xp_events_quest_id_fkey"
      columns: ["quest_id"]
isOneToOne: false
      referencedRelation: "quests"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "xp_events_scan_id_fkey"
      columns: ["scan_id"]
isOneToOne: false
      referencedRelation: "scans"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            "club_map_pins": {
                  Row: {
                    "areas": (string)[] | null,"chappers_rating": number | null,"facilities": (string)[] | null,"has_booking": boolean,"has_perk": boolean | null,"id": number,"in_quest": boolean | null,"indoor_courts": number | null,"lat": number | null,"lng": number | null,"location_precision": Database["public"]['Enums']["location_precision"],"name": string,"on_chappers_tour": boolean,"outdoor_courts": number | null,"partner_status": Database["public"]['Enums']["partner_status"],"player_score": number | null,"review_count": number | null,"slug": string,"status": Database["public"]['Enums']["club_status"],"total_courts": number | null,"town": string | null
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"club_reviews": {
                  Row: {
                    "atmosphere": number | null,"author_handle": string | null,"author_name": string | null,"body": string | null,"club_id": number,"courts": number | null,"created_at": string,"facilities": number | null,"id": number,"overall": number,"played_month": string | null,"reply_at": string | null,"reply_body": string | null,"updated_at": string,"value": number | null,"verified_visit": boolean
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "reviews_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "club_map_pins"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reviews_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "clubs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reviews_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "waitlist_report"
      referencedColumns: ["club_id"]
    }
                  ]
                },"my_collection": {
                  Row: {
                    "club_id": number,"first_scanned_at": string | null,"name": string,"slug": string,"tier": Database["public"]['Enums']["badge_tier"] | null,"town": string | null,"visits": number | null
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "scans_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "club_map_pins"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "scans_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "clubs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "scans_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "waitlist_report"
      referencedColumns: ["club_id"]
    }
                  ]
                },"my_held_rewards": {
                  Row: {
                    "details": string | null,"held_at": string,"hold_until": string,"id": number,"level": number | null,"quest_title": string | null,"retailer": string,"retailer_logo": string | null,"source": string,"title": string,"value_pence": number | null
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"my_progress": {
                  Row: {
                    "coins": number,"level": number,"level_title": string | null,"level_xp": number | null,"next_level": number | null,"next_level_coins": number | null,"next_level_xp": number | null,"xp": number
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"my_quests": {
                  Row: {
                    "audience": string,"badge_name": string | null,"badge_tier": Database["public"]['Enums']["badge_tier"] | null,"cadence": Database["public"]['Enums']["quest_cadence"],"category": string | null,"coin_style": string,"coins": number | null,"completed_at": string | null,"description": string | null,"ends_at": string | null,"featured_by": string | null,"featured_colour": string | null,"goal": number | null,"id": number,"pro_only": boolean,"progress": number | null,"reward_result": string | null,"reward_title": string | null,"rule": NonNullable<Json>,"slug": string,"sort_order": number,"starts_at": string | null,"target": number,"tier": Database["public"]['Enums']["badge_tier"] | null,"tier_targets": (number)[] | null,"title": string,"xp": number | null
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"my_rewards": {
                  Row: {
                    "assigned_at": string | null,"code": string,"code_expires_at": string | null,"details": string | null,"expires_at": string | null,"id": number,"retailer": string,"retailer_logo": string | null,"state": string | null,"terms": string | null,"title": string,"used_at": string | null,"value_pence": number | null,"website_url": string | null
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"my_shipments": {
                  Row: {
                    "address_line1": string | null,"address_line2": string | null,"created_at": string,"details": string | null,"full_name": string | null,"id": number,"postcode": string | null,"shipped_at": string | null,"status": string,"title": string,"town": string | null
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"pro_report": {
                  Row: {
                    "expires_at": string | null,"handle": string | null,"paid_since": string | null,"period": string | null,"referral_code": string | null,"source": string,"started_at": string,"status": string,"user_id": string,"will_renew": boolean
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"profile_holds": {
                  Row: {
                    "display_name": string | null,"handle": string | null,"held_at": string | null,"held_reason": string | null,"id": string,"invited_by": string | null,"phone_verified_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                           "display_name"?: string | null,"handle"?: never,"held_at"?: string | null,"held_reason"?: string | null,"id"?: string | null,"invited_by"?: string | null,"phone_verified_at"?: string | null
                         }
                        Update: {
                           "display_name"?: string | null,"handle"?: never,"held_at"?: string | null,"held_reason"?: string | null,"id"?: string | null,"invited_by"?: string | null,"phone_verified_at"?: string | null
                         }
                        Relationships: [
                    
                  ]
                },"push_outbox": {
                  Row: {
                    "msg": Json | null,"note_id": number,"token": string
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"reward_code_report": {
                  Row: {
                    "assigned_at": string | null,"code": string,"expires_at": string | null,"retailer": string,"reward": string,"reward_id": number,"used_at": string | null,"used_by": string | null
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"reward_stock": {
                  Row: {
                    "given": number | null,"remaining": number | null,"reward_id": number,"title": string
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"waitlist_report": {
                  Row: {
                    "club_id": number,"name": string,"picks": number | null,"slug": string,"town": string | null
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                }
          }
          Functions: {
            "accept_club_invite":
{ Args: { "contact_name": string,"role_at_club": string,"token": string }; Returns: Json
                           },
"accept_invite":
{ Args: { "code": string }; Returns: string
                           },
"activity_feed":
{ Args: { "max_rows"?: number,"scope"?: string }; Returns: Json
                           },
"add_club_media":
{ Args: { "media_height"?: number,"media_seconds"?: number,"media_width"?: number,"object_path": string,"target_club": number }; Returns: Json
                           },
"add_crew_score":
{ Args: { "against": (string)[],"club_slug": string,"day": string,"finished"?: boolean,"partner": string,"sets": Json }; Returns: string
                           },
"add_game_invites":
{ Args: { "handles": (string)[],"inviter": string,"target_game": string,"whole_crew": boolean }; Returns: number
                           },
"add_note":
{ Args: { "details": Json,"note_kind": string,"player": string }; Returns: undefined
                           },
"add_use":
{ Args: { "club": number,"use_kind": string }; Returns: undefined
                           },
"admin_health":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"against":
{ Args: { "other": string,"player": string }; Returns: Json
                           },
"answer_challenge":
{ Args: { "answer": string,"club_slug"?: string,"fixture": string,"other_starts"?: string,"starts"?: string }; Returns: string
                           },
"answer_court_ask":
{ Args: { "post": number,"yes": boolean }; Returns: boolean
                           },
"answer_crew_score":
{ Args: { "finished"?: boolean,"match": number,"sets"?: Json }; Returns: string
                           },
"answer_game":
{ Args: { "answer": string,"game": string }; Returns: string
                           },
"answer_match":
{ Args: { "match": string,"yes": boolean }; Returns: string
                           },
"answer_match_score":
{ Args: { "finished"?: boolean,"match": string,"sets"?: Json }; Returns: string
                           },
"apply_club_places":
{ Args: { "ids": (number)[] }; Returns: number
                           },
"apply_membership_event":
{ Args: { "event": Json }; Returns: Json
                           },
"apply_pro_event":
{ Args: { "event": Json }; Returns: Json
                           },
"apply_quest_coin_names":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"apply_stripe_subscription":
{ Args: { "customer_id": string,"new_status": string,"period_end"?: string,"plan_billing": string,"plan_ends"?: string,"plan_started"?: string,"plan_tier": string,"subscription_id": string,"target_club": number }; Returns: undefined
                           },
"ask_about_court":
{ Args: { "handles": (string)[],"post": number }; Returns: number
                           },
"ask_crew_to_fixture":
{ Args: { "date_id": number }; Returns: number
                           },
"award_crowns":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"block_player":
{ Args: { "target_handle": string }; Returns: string
                           },
"blocked_between":
{ Args: { "a": string,"b": string }; Returns: boolean
                           },
"board_rows":
{ Args: { "season": string,"them": number,"us": number,"viewer": string,"which": string }; Returns: Json
                           },
"board_visible":
{ Args: { "player": string }; Returns: boolean
                           },
"book_match":
{ Args: { "link"?: string,"match": string }; Returns: string
                           },
"buy_item":
{ Args: { "target_item": number }; Returns: Json
                           },
"buy_reward":
{ Args: { "target_reward": number }; Returns: Json
                           },
"calendar_jobs":
{ Args: { "at"?: string }; Returns: undefined
                           },
"calendar_message":
{ Args: { "extra": Json,"kind": string,"player": string }; Returns: Json
                           },
"call_off_event":
{ Args: { "event": string,"message"?: string }; Returns: Json
                           },
"call_off_match":
{ Args: { "match": string }; Returns: string
                           },
"can_challenge":
{ Args: { "player": string,"them": number,"us": number }; Returns: boolean
                           },
"can_confirm":
{ Args: { "m": Omit<Database["public"]['Tables']["matches"]['Row'], Database["public"]['Tables']["matches"]['ComputedFields']>,"player": string }; Returns: boolean
                           },
"can_edit_club_media":
{ Args: { "target_club": number }; Returns: boolean
                           },
"can_name":
{ Args: { "player": string,"viewer": string }; Returns: boolean
                           },
"can_pick_pair":
{ Args: { "m": Omit<Database["public"]['Tables']["matches"]['Row'], Database["public"]['Tables']["matches"]['ComputedFields']>,"player": string,"which": string }; Returns: boolean
                           },
"can_shop":
{ Args: { "player": string }; Returns: boolean
                           },
"cancel_crew_invite":
{ Args: { "target_handle": string }; Returns: string
                           },
"cancel_double_xp":
{ Args: { "boost": number }; Returns: undefined
                           },
"cancel_fixture":
{ Args: { "fixture": string }; Returns: string
                           },
"cancel_game":
{ Args: { "game": string }; Returns: string
                           },
"captain_of":
{ Args: { "target_crew": number }; Returns: string
                           },
"challenge_crew":
{ Args: { "club_slug": string,"courts": number,"crew": number,"starts": string,"two_dates": boolean }; Returns: Json
                           },
"change_game":
{ Args: { "club_slug": string,"friends_can_see": boolean,"game": string,"game_note"?: string,"link"?: string,"player_spots": number,"starts": string }; Returns: Json
                           },
"change_league_pair":
{ Args: { "pair": number,"players": (string)[] }; Returns: string
                           },
"character_art":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"check_crew_name":
{ Args: { "crew_name": string }; Returns: string
                           },
"choose_club_plan":
{ Args: { "contract_agreed"?: boolean,"plan_billing": string,"plan_tier": string,"target_club": number }; Returns: Json
                           },
"choose_flagship_plan":
{ Args: { "token": string }; Returns: Json
                           },
"circle_of":
{ Args: { "player": string }; Returns: (string)[]
                           },
"claim_held_rewards":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"claim_pending_rewards":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"clock":
{ Args: { "at": string }; Returns: string
                           },
"club_badge_visits":
{ Args: { "tier": string }; Returns: number
                           },
"club_boost_at":
{ Args: { "at": string,"target_club": number }; Returns: number
                           },
"club_boost_status":
{ Args: { "club_slug": string }; Returns: Json
                           },
"club_calendar":
{ Args: { "club_slug": string }; Returns: Json
                           },
"club_cards":
{ Args: Record<PropertyKey, never>; Returns: {
              "booking_url": string,"club_id": number,"logo_path": string,"photos": Json,"tier": string
            }[]
                           },
"club_coin_pictures":
{ Args: Record<PropertyKey, never>; Returns: {
              "folder": string,"slug": string
            }[]
                           },
"club_coins_due":
{ Args: { "current_design"?: number }; Returns: {
              "club_id": number,"logo_path": string,"old_folder": string
            }[]
                           },
"club_country":
{ Args: { "target_club": number }; Returns: string
                           },
"club_crown_admin":
{ Args: { "club_slug": string }; Returns: Json
                           },
"club_crown_board":
{ Args: { "club_slug": string,"max_rows"?: number }; Returns: Json
                           },
"club_crown_board_core":
{ Args: { "club_slug": string,"max_rows"?: number }; Returns: Json
                           },
"club_crown_history":
{ Args: { "max_rows"?: number,"target_club": number }; Returns: Json
                           },
"club_event":
{ Args: { "event": string }; Returns: Json
                           },
"club_event_numbers":
{ Args: { "club_slug": string }; Returns: Json
                           },
"club_event_row":
{ Args: { "event": string }; Returns: Json
                           },
"club_fixed_report":
{ Args: { "report": number }; Returns: undefined
                           },
"club_has_crown":
{ Args: { "target_club": number }; Returns: boolean
                           },
"club_invite_report":
{ Args: { "max_rows"?: number }; Returns: {
              "claimed_at": string,"club_name": string,"club_slug": string,"contact_name": string,"created_at": string,"email": string,"expires_at": string,"flagship": boolean,"id": number,"offer": string,"opened_at": string,"plan_status": string,"revoked_at": string,"sent_by_name": string,"tier": string
            }[]
                           },
"club_is_listed":
{ Args: { "s": Database["public"]['Enums']["club_status"] }; Returns: boolean
                           },
"club_live_events":
{ Args: { "target_club": number }; Returns: number
                           },
"club_media_allowance":
{ Args: { "media_kind": string,"target_club": number }; Returns: number
                           },
"club_media_file_count":
{ Args: { "target_club": number }; Returns: number
                           },
"club_media_folder_club":
{ Args: { "object_name": string }; Returns: number
                           },
"club_media_public":
{ Args: { "club_slug": string }; Returns: {
              "height": number,"kind": string,"path": string,"seconds": number,"width": number
            }[]
                           },
"club_month_ranks":
{ Args: { "target_month": string }; Returns: {
              "club_id": number,"last_visit": string,"rnk": number,"user_id": string,"visits": number
            }[]
                           },
"club_numbers":
{ Args: { "club_slug": string }; Returns: Json
                           },
"club_recent_scans":
{ Args: { "days"?: number }; Returns: {
              "club_id": number,"scans": number
            }[]
                           },
"club_report_todos":
{ Args: { "club_slug": string }; Returns: Json
                           },
"club_review_summary":
{ Args: { "target_club": number }; Returns: Json
                           },
"club_tags":
{ Args: { "c": Omit<Database["public"]['Tables']["clubs"]['Row'], Database["public"]['Tables']["clubs"]['ComputedFields']> }; Returns: (string)[]
                           },
"club_takes_reviews":
{ Args: { "target_club": number }; Returns: boolean
                           },
"club_tier":
{ Args: { "target_club": number }; Returns: string
                           },
"club_visit_ranks":
{ Args: Record<PropertyKey, never>; Returns: {
              "club_id": number,"last_visit": string,"rnk": number,"user_id": string,"visits": number
            }[]
                           },
"club_want_counts":
{ Args: { "club_ids": (number)[] }; Returns: {
              "club_id": number,"wants": number
            }[]
                           },
"club_wants_summary":
{ Args: { "club_slug": string }; Returns: Json
                           },
"club_whats_on":
{ Args: { "club_slug": string }; Returns: Json
                           },
"clubs_near":
{ Args: { "lat": number,"lng": number,"radius_m"?: number }; Returns: {
              "distance_m": number,"id": number,"name": string,"slug": string,"town": string
            }[]
                           },
"coin_owners":
{ Args: Record<PropertyKey, never>; Returns: {
              "hunters": number,"metal": Database["public"]['Enums']["badge_tier"],"owners": number,"quest_id": number
            }[]
                           },
"compete_home":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"count_game_link":
{ Args: { "booked"?: boolean,"code": string }; Returns: undefined
                           },
"count_use":
{ Args: { "club_slug"?: string,"use_kind": string }; Returns: undefined
                           },
"country_name":
{ Args: { "code": string }; Returns: string
                           },
"court_audience":
{ Args: { "starts": string,"target_club": number }; Returns: (string)[]
                           },
"court_detail":
{ Args: { "lat"?: number,"lng"?: number,"post": number }; Returns: Json
                           },
"court_gone":
{ Args: { "post": number }; Returns: boolean
                           },
"court_message":
{ Args: { "extra": Json,"kind": string,"player": string }; Returns: Json
                           },
"court_reach":
{ Args: { "club_slug": string,"starts": string }; Returns: number
                           },
"court_view":
{ Args: { "here": unknown,"target_post": number,"viewer": string }; Returns: Json
                           },
"courts_near":
{ Args: { "lat"?: number,"lng"?: number,"miles"?: number }; Returns: Json
                           },
"create_base_quests":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"create_club_invite":
{ Args: { "invite_email": string,"invite_name"?: string,"invite_offer"?: string,"target_club": number }; Returns: string
                           },
"create_crew":
{ Args: { "crew_name": string }; Returns: string
                           },
"create_starter_quests":
{ Args: { "min_partners"?: number }; Returns: Json
                           },
"crew_allowed":
{ Args: { "player": string }; Returns: boolean
                           },
"crew_board":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"crew_card":
{ Args: { "target_crew": number,"viewer": string }; Returns: Json
                           },
"crew_city":
{ Args: { "target_crew": number }; Returns: number
                           },
"crew_club_picks":
{ Args: { "lat": number,"lng": number,"max_rows"?: number,"only_bagged"?: boolean,"radius_m"?: number }; Returns: Json
                           },
"crew_fixture":
{ Args: { "fixture": string }; Returns: Json
                           },
"crew_game_jobs":
{ Args: { "at"?: string }; Returns: number
                           },
"crew_game_message":
{ Args: { "extra": Json,"kind": string,"player": string }; Returns: Json
                           },
"crew_head_to_head":
{ Args: { "crew": number }; Returns: Json
                           },
"crew_home":
{ Args: { "target_crew": number }; Returns: unknown
                           },
"crew_initials":
{ Args: { "c": Omit<Database["public"]['Tables']["crews"]['Row'], Database["public"]['Tables']["crews"]['ComputedFields']> }; Returns: string
                           },
"crew_join_block":
{ Args: { "player": string,"target_crew": number }; Returns: string
                           },
"crew_left_lately":
{ Args: { "player": string,"target_crew": number }; Returns: boolean
                           },
"crew_level_no":
{ Args: { "target_crew": number }; Returns: number
                           },
"crew_level_view":
{ Args: { "target_crew": number }; Returns: Json
                           },
"crew_match":
{ Args: { "match": string }; Returns: Json
                           },
"crew_match_view":
{ Args: { "target_match": number,"viewer": string }; Returns: Json
                           },
"crew_of":
{ Args: { "player": string }; Returns: number
                           },
"crew_quest_matches":
{ Args: { "q": Omit<Database["public"]['Tables']["quests"]['Row'], Database["public"]['Tables']["quests"]['ComputedFields']>,"target_crew": number }; Returns: {
              "bucket": string,"club_id": number,"scan_day": string,"scan_id": number,"scanned_at": string,"user_id": string
            }[]
                           },
"crew_quest_progress_for":
{ Args: { "q": Omit<Database["public"]['Tables']["quests"]['Row'], Database["public"]['Tables']["quests"]['ComputedFields']>,"target_crew": number }; Returns: number
                           },
"crew_rows":
{ Args: { "season": string,"target_crew": number,"viewer": string }; Returns: Json
                           },
"crew_rule_ok":
{ Args: { "r": Json }; Returns: boolean
                           },
"crew_scan_result":
{ Args: { "player": string,"target_club": number }; Returns: Json
                           },
"crew_scan_xp":
{ Args: { "s": Omit<Database["public"]['Tables']["scans"]['Row'], Database["public"]['Tables']["scans"]['ComputedFields']> }; Returns: number
                           },
"crew_standings":
{ Args: { "season": string,"target_crew": number }; Returns: {
              "d": number,"l": number,"pts": number,"rnk": number,"user_id": string,"w": number
            }[]
                           },
"crew_streak":
{ Args: { "target_crew": number }; Returns: number
                           },
"crew_table":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"crews_to_challenge":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"crown_holders":
{ Args: Record<PropertyKey, never>; Returns: {
              "club_id": number,"user_id": string,"visits": number
            }[]
                           },
"crown_nudges":
{ Args: { "at"?: string }; Returns: number
                           },
"crown_prize_for":
{ Args: { "target_club": number,"target_month": string }; Returns: Json
                           },
"crown_win":
{ Args: { "winner": number }; Returns: Json
                           },
"date_points":
{ Args: { "score": Json }; Returns: Record<string, unknown>
                           },
"day_part":
{ Args: { "at": string }; Returns: string
                           },
"decide_claim":
{ Args: { "approve": boolean,"claim": number,"note"?: string }; Returns: undefined
                           },
"decide_scan_request":
{ Args: { "confirm": boolean,"request": number }; Returns: Json
                           },
"delete_draft_event":
{ Args: { "event": string }; Returns: boolean
                           },
"delete_my_account":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"delete_review_reply":
{ Args: { "review": number }; Returns: undefined
                           },
"drop_crew_score":
{ Args: { "match": number }; Returns: boolean
                           },
"drop_game_score":
{ Args: { "game": string }; Returns: boolean
                           },
"email_domain_matches":
{ Args: { "email": string,"website": string }; Returns: boolean
                           },
"enter_league":
{ Args: { "league": number,"players": (string)[] }; Returns: string
                           },
"event_check_in":
{ Args: { "at": string,"club": number,"player": string,"scan": number }; Returns: number
                           },
"event_detail":
{ Args: { "event": string,"lat"?: number,"lng"?: number }; Returns: Json
                           },
"event_fill":
{ Args: { "event": string }; Returns: number
                           },
"event_jobs":
{ Args: { "at"?: string }; Returns: number
                           },
"event_link":
{ Args: { "event": string }; Returns: Json
                           },
"event_message_words":
{ Args: { "extra": Json,"note": string,"player": string }; Returns: Json
                           },
"event_offers":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"event_quest":
{ Args: { "event_kind": string,"viewer": string }; Returns: Json
                           },
"event_scan_from":
{ Args: { "e": Omit<Database["public"]['Tables']["club_events"]['Row'], Database["public"]['Tables']["club_events"]['ComputedFields']> }; Returns: string
                           },
"event_scan_until":
{ Args: { "e": Omit<Database["public"]['Tables']["club_events"]['Row'], Database["public"]['Tables']["club_events"]['ComputedFields']> }; Returns: string
                           },
"event_taken":
{ Args: { "event": string }; Returns: number
                           },
"event_view":
{ Args: { "here": unknown,"target_event": string,"viewer": string }; Returns: Json
                           },
"extend_weekly_events":
{ Args: { "only_series"?: string }; Returns: number
                           },
"face":
{ Args: { "named"?: boolean,"player": string,"viewer": string }; Returns: Json
                           },
"faces":
{ Args: { "people": (string)[],"viewer": string }; Returns: Json
                           },
"find_crews":
{ Args: { "lat"?: number,"lng"?: number,"words"?: string }; Returns: Json
                           },
"find_guests":
{ Args: { "words"?: string }; Returns: Json
                           },
"finish_league":
{ Args: { "target_league": number }; Returns: undefined
                           },
"fixture_date_problem":
{ Args: { "club": number,"starts": string }; Returns: string
                           },
"fixture_view":
{ Args: { "target_fixture": string,"viewer": string }; Returns: Json
                           },
"flip_sets":
{ Args: { "flip": boolean,"sets": Json }; Returns: Json
                           },
"follow_club":
{ Args: { "club_slug": string,"following": boolean }; Returns: boolean
                           },
"founding_deal_open":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"free_between":
{ Args: { "from_day": string,"people": (string)[],"to_day": string }; Returns: {
              "day": string,"part": string,"user_id": string
            }[]
                           },
"free_match":
{ Args: { "player": string }; Returns: {
              "day": string,"part": string,"people": (string)[]
            }[]
                           },
"friend_ids":
{ Args: { "target_user": string }; Returns: (string)[]
                           },
"friend_picks":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"friends_bagged":
{ Args: Record<PropertyKey, never>; Returns: {
              "club_id": number,"friends": number
            }[]
                           },
"from_point":
{ Args: { "lat": number,"lng": number,"player": string }; Returns: unknown
                           },
"game_after":
{ Args: { "game": string }; Returns: Json
                           },
"game_as_match":
{ Args: { "target_game": string,"viewer": string }; Returns: Json
                           },
"game_detail":
{ Args: { "game": string }; Returns: Json
                           },
"game_jobs":
{ Args: { "at"?: string }; Returns: number
                           },
"game_link":
{ Args: { "code": string }; Returns: Json
                           },
"game_problem":
{ Args: { "game_note": string,"link": string,"player_spots": number,"starts": string }; Returns: string
                           },
"game_taken":
{ Args: { "target_game": string }; Returns: number
                           },
"game_view":
{ Args: { "target_game": string,"viewer": string }; Returns: Json
                           },
"game_when":
{ Args: { "at": string }; Returns: string
                           },
"games_without_coin":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"give_crew_xp":
{ Args: { "how_much": number,"target_crew": number,"what_for": string,"why": string }; Returns: number
                           },
"give_level_reward":
{ Args: { "reached": number,"target_user": string }; Returns: string
                           },
"give_quest_reward":
{ Args: { "q": Omit<Database["public"]['Tables']["quests"]['Row'], Database["public"]['Tables']["quests"]['ComputedFields']>,"target_user": string }; Returns: string
                           },
"give_shipping_address":
{ Args: { "full_name": string,"line1": string,"line2": string,"postcode": string,"shipment": number,"town": string }; Returns: string
                           },
"grant_prize_items":
{ Args: { "target_user": string }; Returns: number
                           },
"grant_reward":
{ Args: { "target_reward": number,"target_user": string }; Returns: Json
                           },
"guest_interested":
{ Args: { "code": string,"device": string,"guest_name": string,"has_booked"?: boolean }; Returns: string
                           },
"guest_ok":
{ Args: { "asker": string,"crew": number,"player": string }; Returns: boolean
                           },
"handle_club_report":
{ Args: { "message"?: string,"new_status": string,"report": number }; Returns: undefined
                           },
"has_staff_role":
{ Args: { "wanted"?: (Database["public"]['Enums']["staff_role"])[] }; Returns: boolean
                           },
"head_to_head":
{ Args: { "lat"?: number,"lng"?: number,"player": string }; Returns: Json
                           },
"home_country":
{ Args: { "player": string }; Returns: string
                           },
"home_county":
{ Args: { "player": string }; Returns: number
                           },
"home_feed":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"hunt_numbers":
{ Args: { "player": string }; Returns: Json
                           },
"i_hold_item":
{ Args: { "target_item": number }; Returns: boolean
                           },
"ids_of":
{ Args: { "handles": (string)[] }; Returns: (string)[]
                           },
"import_clubs":
{ Args: { "rows": Json }; Returns: Json
                           },
"initials_problem":
{ Args: { "initials": string }; Returns: string
                           },
"invite_preview":
{ Args: { "token": string }; Returns: Json
                           },
"invite_to_crew":
{ Args: { "target_handle": string }; Returns: string
                           },
"invite_to_event":
{ Args: { "event": string,"handles"?: (string)[],"whole_crew"?: boolean }; Returns: number
                           },
"invite_to_game":
{ Args: { "game": string,"handles": (string)[],"whole_crew"?: boolean }; Returns: number
                           },
"invite_token_hash":
{ Args: { "token": string }; Returns: string
                           },
"is_admin":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"is_club_member":
{ Args: { "target_club": number }; Returns: boolean
                           },
"is_pro":
{ Args: { "player": string }; Returns: boolean
                           },
"item_on_sale":
{ Args: { "i": Omit<Database["public"]['Tables']["items"]['Row'], Database["public"]['Tables']["items"]['ComputedFields']> }; Returns: boolean
                           },
"item_stock_left":
{ Args: { "target_item": number }; Returns: number
                           },
"join_event":
{ Args: { "event": string,"first_name": string,"over_18"?: boolean }; Returns: string
                           },
"join_fixture":
{ Args: { "coming": boolean,"date_id": number }; Returns: string
                           },
"join_match":
{ Args: { "code": string }; Returns: Json
                           },
"join_waitlist":
{ Args: { "clubs"?: (number)[],"consent"?: boolean,"email": string,"home_area"?: number,"via"?: string }; Returns: Json
                           },
"knows_crew":
{ Args: { "player": string,"them": number,"us": number }; Returns: boolean
                           },
"leaderboard":
{ Args: { "area"?: number,"max_rows"?: number,"metric"?: string,"period"?: string,"scope"?: string }; Returns: Json
                           },
"league_admin":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"league_jobs":
{ Args: { "at"?: string }; Returns: number
                           },
"league_matches":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"league_message":
{ Args: { "extra": Json,"note": string,"player": string }; Returns: Json
                           },
"league_open_to":
{ Args: { "city": number,"test": boolean,"viewer": string }; Returns: boolean
                           },
"league_pairs_to_enter":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"league_standings":
{ Args: { "target_league": number }; Returns: {
              "crew_id": number,"d": number,"l": number,"played": number,"pts": number,"rnk": number,"w": number
            }[]
                           },
"league_view":
{ Args: { "target_league": number,"viewer": string }; Returns: Json
                           },
"leave_crew":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"leave_event":
{ Args: { "event": string }; Returns: boolean
                           },
"leave_league":
{ Args: { "league": number }; Returns: string
                           },
"level_message":
{ Args: { "extra": Json }; Returns: Json
                           },
"level_road":
{ Args: { "max_level"?: number }; Returns: Json
                           },
"link_club_areas_by_boundary":
{ Args: { "target_club": number }; Returns: undefined
                           },
"live_boosts":
{ Args: Record<PropertyKey, never>; Returns: {
              "club_id": number,"ends_at": string,"multiplier": number,"slug": string,"starts_at": string
            }[]
                           },
"make_captain":
{ Args: { "target_handle": string }; Returns: string
                           },
"mark_crown_prize_given":
{ Args: { "given"?: boolean,"winner": number }; Returns: undefined
                           },
"mark_notifications_read":
{ Args: { "ids"?: (number)[] }; Returns: undefined
                           },
"mark_reward_used":
{ Args: { "code_id": number,"used"?: boolean }; Returns: undefined
                           },
"mark_shipment":
{ Args: { "new_status": string,"shipment": number }; Returns: undefined
                           },
"match_check_in":
{ Args: { "at": string,"club": number,"player": string }; Returns: number
                           },
"match_confirmers":
{ Args: { "m": Omit<Database["public"]['Tables']["matches"]['Row'], Database["public"]['Tables']["matches"]['ComputedFields']> }; Returns: (string)[]
                           },
"match_free":
{ Args: { "match": string }; Returns: Json
                           },
"match_from_game":
{ Args: { "game": string }; Returns: Json
                           },
"match_jobs":
{ Args: { "at"?: string }; Returns: number
                           },
"match_link":
{ Args: { "code": string }; Returns: Json
                           },
"match_message":
{ Args: { "extra": Json,"note": string,"player": string }; Returns: Json
                           },
"match_needs_scan":
{ Args: { "m": Omit<Database["public"]['Tables']["matches"]['Row'], Database["public"]['Tables']["matches"]['ComputedFields']> }; Returns: boolean
                           },
"match_not_played":
{ Args: { "match": string }; Returns: string
                           },
"match_note":
{ Args: { "by_who": string,"note_kind": string,"people": (string)[],"target_match": string }; Returns: undefined
                           },
"match_offer":
{ Args: { "game": string }; Returns: Json
                           },
"match_people":
{ Args: { "only_side"?: string,"target_match": string }; Returns: (string)[]
                           },
"match_rows":
{ Args: { "season": string,"them": number,"us": number,"which": string }; Returns: {
              "at": string,"crew_id": number,"games_up": number,"match_id": string,"pts": number,"r": string,"sets_up": number,"user_id": string
            }[]
                           },
"match_settle":
{ Args: { "by_who": string,"target_match": string }; Returns: string
                           },
"match_side":
{ Args: { "m": Omit<Database["public"]['Tables']["matches"]['Row'], Database["public"]['Tables']["matches"]['ComputedFields']>,"viewer": string,"which": string }; Returns: Json
                           },
"match_standings":
{ Args: { "season": string,"them": number,"us": number,"which": string }; Returns: {
              "crew_id": number,"form": Json,"played": number,"pts": number,"rnk": number,"user_id": string
            }[]
                           },
"match_view":
{ Args: { "target_match": string,"viewer": string }; Returns: Json
                           },
"matches_for":
{ Args: { "player": string }; Returns: Json
                           },
"merge_clubs":
{ Args: { "keep": number,"remove": number }; Returns: undefined
                           },
"message_event":
{ Args: { "event": string,"message": string }; Returns: Json
                           },
"moderate":
{ Args: { "decision": string,"hold_account"?: boolean,"profile"?: string,"reason"?: string,"review"?: number,"target": Database["public"]['Enums']["report_target"] }; Returns: undefined
                           },
"moderate_crew_name":
{ Args: { "crew": number,"remove": boolean }; Returns: undefined
                           },
"most_wanted_clubs":
{ Args: { "max_rows"?: number }; Returns: {
              "club_id": number,"last_want": string,"name": string,"slug": string,"status": Database["public"]['Enums']["club_status"],"town": string,"wants": number
            }[]
                           },
"move_club_media":
{ Args: { "media_id": number,"step": number }; Returns: undefined
                           },
"my_blocks":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"my_calendar":
{ Args: { "from_day": string,"to_day": string }; Returns: Json
                           },
"my_club_event":
{ Args: { "event": string }; Returns: {
              "adults_only": boolean,
"booking": string,
"booking_url": string | null,
"club_id": number,
"created_at": string,
"created_by": string | null,
"details": string | null,
"ends_at": string,
"id": string,
"kind": string,
"level": string,
"listed": number | null,
"off_message": string | null,
"places": number | null,
"price_pence": number | null,
"reminded_at": string | null,
"repeats": boolean,
"series_id": string | null,
"starts_at": string,
"status": string,
"taps": number,
"tidied_at": string | null,
"title": string,
"told_at": string | null,
"updated_at": string
            }
                          SetofOptions: {
        from: "*"
        to: "club_events"
        isOneToOne: true
        isSetofReturn: false
      } },
"my_court_alerts":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"my_crew":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"my_crew_id":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"my_crew_level":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"my_crew_quests":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"my_crew_record":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"my_crown_coins":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"my_crowns":
{ Args: Record<PropertyKey, never>; Returns: {
              "club_id": number,"leading_now": boolean,"name": string,"slug": string,"town": string,"visits": number,"wins": number
            }[]
                           },
"my_fixtures":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"my_free_days":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"my_friends":
{ Args: Record<PropertyKey, never>; Returns: {
              "display_name": string,"handle": string,"home_club": string,"since": string,"state": string,"user_id": string
            }[]
                           },
"my_invite_code":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"my_league":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"my_matches":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"my_notifications":
{ Args: { "max_rows"?: number }; Returns: Json
                           },
"my_passes":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"my_pro":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"my_rivals":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"my_season":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"my_showcase":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"name_problem":
{ Args: { "max_length"?: number,"name": string }; Returns: string
                           },
"nation_from_location":
{ Args: { "g": unknown }; Returns: string
                           },
"nation_from_postcode":
{ Args: { "pc": string }; Returns: string
                           },
"near_when":
{ Args: { "at": string }; Returns: string
                           },
"new_game_link":
{ Args: { "game": string }; Returns: string
                           },
"note_suggested_club":
{ Args: { "came_from": string,"club_slug": string }; Returns: undefined
                           },
"notification_inbox":
{ Args: { "max_rows"?: number }; Returns: Json
                           },
"nudge_match":
{ Args: { "match": string }; Returns: string
                           },
"on_game_list":
{ Args: { "target_game": string }; Returns: boolean
                           },
"open_game_link":
{ Args: { "code": string }; Returns: Json
                           },
"open_test_league":
{ Args: { "city": number }; Returns: string
                           },
"ordinal":
{ Args: { "n": number }; Returns: string
                           },
"owns_item":
{ Args: { "player": string,"target_item": number }; Returns: boolean
                           },
"part_gone":
{ Args: { "day": string,"part": string }; Returns: boolean
                           },
"part_start":
{ Args: { "day": string,"part": string }; Returns: string
                           },
"pick_match_pair":
{ Args: { "match": string,"pair": (string)[],"side"?: string }; Returns: string
                           },
"place_quest_steps":
{ Args: { "partners": number }; Returns: (number)[]
                           } |
{ Args: { "cap": number,"partners": number }; Returns: (number)[]
                           },
"place_slug":
{ Args: { "name": string }; Returns: string
                           },
"plan_game":
{ Args: { "club_slug": string,"friends_can_see"?: boolean,"game_note"?: string,"invite"?: (string)[],"link"?: string,"player_spots"?: number,"starts": string,"whole_crew"?: boolean }; Returns: Json
                           },
"player_figures":
{ Args: { "handles": (string)[] }; Returns: {
              "full_path": string,"handle": string,"head_path": string
            }[]
                           },
"player_heads":
{ Args: { "handles": (string)[] }; Returns: {
              "handle": string,"head_path": string
            }[]
                           },
"player_insights":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"player_profile":
{ Args: { "profile_handle": string }; Returns: Json
                           },
"player_profile_core":
{ Args: { "profile_handle": string }; Returns: Json
                           },
"players_kept":
{ Args: { "from_day": number,"to_day": number }; Returns: Json
                           },
"post_free_court":
{ Args: { "club_slug": string,"length_minutes": number,"link": string,"price_pence": number,"starts": string }; Returns: Json
                           },
"pounds":
{ Args: { "pence": number }; Returns: string
                           },
"pro_xp":
{ Args: { "base": number,"player": string }; Returns: number
                           },
"process_held_rewards":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"public_profile":
{ Args: { "profile_handle": string }; Returns: Json
                           },
"push_message":
{ Args: { "note_id": number }; Returns: Json
                           },
"quest_club_ok":
{ Args: { "c": Omit<Database["public"]['Tables']["clubs"]['Row'], Database["public"]['Tables']["clubs"]['ComputedFields']>,"ctx": Database["public"]['CompositeTypes']["quest_context"],"for_target": boolean,"my_first": string,"quest": number,"r": Json,"target_user": string }; Returns: boolean
                           },
"quest_context_for":
{ Args: { "target_user": string }; Returns: Database["public"]['CompositeTypes']["quest_context"]
                          SetofOptions: {
        from: "*"
        to: "quest_context"
        isOneToOne: true
        isSetofReturn: false
      } },
"quest_forecast":
{ Args: { "club_slug": string,"play_at"?: string }; Returns: Json
                           },
"quest_forecasts":
{ Args: { "club_slugs": (string)[] }; Returns: Json
                           },
"quest_goal_for":
{ Args: { "ctx": Database["public"]['CompositeTypes']["quest_context"],"q": Omit<Database["public"]['Tables']["quests"]['Row'], Database["public"]['Tables']["quests"]['ComputedFields']>,"target_user": string }; Returns: number
                           },
"quest_is_live":
{ Args: { "q": Omit<Database["public"]['Tables']["quests"]['Row'], Database["public"]['Tables']["quests"]['ComputedFields']> }; Returns: boolean
                           },
"quest_match_count":
{ Args: { "player": string,"q": Omit<Database["public"]['Tables']["quests"]['Row'], Database["public"]['Tables']["quests"]['ComputedFields']> }; Returns: number
                           },
"quest_matches":
{ Args: { "ctx": Database["public"]['CompositeTypes']["quest_context"],"q": Omit<Database["public"]['Tables']["quests"]['Row'], Database["public"]['Tables']["quests"]['ComputedFields']>,"target_user": string }; Returns: {
              "bucket": string,"club_id": number,"scan_day": string,"scan_id": number,"scanned_at": string
            }[]
                           },
"quest_needs_friends":
{ Args: { "rule": Json }; Returns: boolean
                           },
"quest_payouts":
{ Args: { "target_user": string }; Returns: {
              "coins": number,"quest_id": number,"step": number,"xp": number
            }[]
                           },
"quest_plan":
{ Args: { "lat"?: number,"lng"?: number,"quest_slug": string }; Returns: Json
                           },
"quest_play_time":
{ Args: { "day": string,"part": string,"r": Json }; Returns: string
                           },
"quest_progress_for":
{ Args: { "ctx": Database["public"]['CompositeTypes']["quest_context"],"q": Omit<Database["public"]['Tables']["quests"]['Row'], Database["public"]['Tables']["quests"]['ComputedFields']>,"target_user": string }; Returns: number
                           },
"quest_progress_from_scans":
{ Args: { "ctx": Database["public"]['CompositeTypes']["quest_context"],"q": Omit<Database["public"]['Tables']["quests"]['Row'], Database["public"]['Tables']["quests"]['ComputedFields']>,"target_user": string }; Returns: number
                           },
"quest_rule_club_count":
{ Args: { "rule": Json }; Returns: number
                           },
"quest_rule_ok":
{ Args: { "r": Json }; Returns: boolean
                           },
"quest_scan_counts":
{ Args: { "ctx": Database["public"]['CompositeTypes']["quest_context"],"q": Omit<Database["public"]['Tables']["quests"]['Row'], Database["public"]['Tables']["quests"]['ComputedFields']>,"s": Omit<Database["public"]['Tables']["scans"]['Row'], Database["public"]['Tables']["scans"]['ComputedFields']> }; Returns: boolean
                           },
"quest_scan_ok":
{ Args: { "at": string,"first_at": string,"local_at": string,"partner_since": string,"r": Json }; Returns: boolean
                           },
"quest_step_share":
{ Args: { "step": number,"total": number }; Returns: number
                           },
"quest_steps_reached":
{ Args: { "p": number,"q": Omit<Database["public"]['Tables']["quests"]['Row'], Database["public"]['Tables']["quests"]['ComputedFields']> }; Returns: number
                           },
"quest_xp":
{ Args: { "q": Omit<Database["public"]['Tables']["quests"]['Row'], Database["public"]['Tables']["quests"]['ComputedFields']> }; Returns: number
                           },
"random_code":
{ Args: { "len"?: number }; Returns: string
                           },
"record_saved_scan":
{ Args: { "accuracy_m"?: number,"club_slug": string,"lat"?: number,"lng"?: number,"scan_code": string,"taken_at": string }; Returns: Json
                           },
"record_scan":
{ Args: { "accuracy_m"?: number,"club_slug": string,"lat"?: number,"lng"?: number,"scan_code": string }; Returns: Json
                           },
"record_scan_core":
{ Args: { "accuracy_m"?: number,"club_slug": string,"lat"?: number,"lng"?: number,"scan_code": string }; Returns: Json
                           },
"record_scan_rewards":
{ Args: { "accuracy_m"?: number,"club_slug": string,"lat"?: number,"lng"?: number,"scan_code": string }; Returns: Json
                           },
"refresh_crew_quests":
{ Args: { "new_scan"?: Omit<Database["public"]['Tables']["scans"]['Row'], Database["public"]['Tables']["scans"]['ComputedFields']>,"scanner"?: string,"target_crew": number }; Returns: undefined
                           },
"refresh_quest_progress":
{ Args: { "friends_only"?: boolean,"target_user": string }; Returns: undefined
                           },
"refresh_review_stats":
{ Args: { "target_club": number }; Returns: undefined
                           },
"register_push_token":
{ Args: { "device_platform": string,"push_token": string }; Returns: undefined
                           },
"release_held_rewards":
{ Args: { "target_user": string }; Returns: number
                           },
"remake_club_coins":
{ Args: { "target_club": number }; Returns: undefined
                           },
"remove_club_media":
{ Args: { "media_id": number }; Returns: string
                           },
"remove_friend":
{ Args: { "other": string }; Returns: undefined
                           },
"remove_from_crew":
{ Args: { "target_handle": string }; Returns: string
                           },
"remove_from_event":
{ Args: { "event": string,"person": number }; Returns: boolean
                           },
"remove_game_guest":
{ Args: { "guest": number }; Returns: boolean
                           },
"rename_crew":
{ Args: { "crew_name": string }; Returns: string
                           },
"reply_to_review":
{ Args: { "body": string,"review": number }; Returns: Json
                           },
"report_club":
{ Args: { "club_slug": string,"report_note"?: string,"report_reason": string }; Returns: number
                           },
"report_content":
{ Args: { "note"?: string,"profile_handle"?: string,"reason": string,"review"?: number,"target": Database["public"]['Enums']["report_target"] }; Returns: string
                           },
"report_crew_name":
{ Args: { "crew": number }; Returns: string
                           },
"respond_crew_invite":
{ Args: { "accept": boolean,"crew": number,"switch"?: boolean }; Returns: string
                           },
"respond_friend_request":
{ Args: { "accept": boolean,"other": string }; Returns: string
                           },
"results_of":
{ Args: { "player": string }; Returns: {
              "at": string,"club_id": number,"crew_id": number,"decider": string,"finished": boolean,"games_lost": number,"games_won": number,"lost": number,"mate": string,"opp": (string)[],"r": string,"ref": string,"sets": Json,"src": string,"won": number
            }[]
                           },
"retune_quest_xp":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"review_clubs":
{ Args: { "decision": Database["public"]['Enums']["club_status"],"ids": (number)[] }; Returns: number
                           },
"revoke_club_invite":
{ Args: { "invite": number }; Returns: undefined
                           },
"rival_board":
{ Args: { "crew": number }; Returns: Json
                           },
"rival_players":
{ Args: { "crew": number }; Returns: Json
                           },
"rival_points":
{ Args: { "season": string,"them": number,"us": number }; Returns: Record<string, unknown>
                           },
"rivals_rows":
{ Args: { "season": string,"us": number,"viewer": string }; Returns: Json
                           },
"rivals_table":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"rotate_scan_code":
{ Args: { "target_club": number }; Returns: string
                           },
"runs_club":
{ Args: { "target_club": number }; Returns: boolean
                           },
"save_event":
{ Args: { "club_slug": string,"event"?: string,"form": Json }; Returns: Json
                           },
"save_free_days":
{ Args: { "slots": Json,"weekly"?: boolean }; Returns: number
                           },
"save_levels":
{ Args: { "rows": Json }; Returns: number
                           },
"save_look":
{ Args: { "look": Json }; Returns: Json
                           },
"say_booked":
{ Args: { "booked": boolean,"event": string }; Returns: string
                           },
"scan_at_event":
{ Args: { "event_kind": string,"scan": number }; Returns: boolean
                           },
"score_counts":
{ Args: { "agreed": string,"scored": string }; Returns: boolean
                           },
"score_fixture":
{ Args: { "courts"?: Json,"date_id": number }; Returns: string
                           },
"score_game":
{ Args: { "against": (string)[],"finished"?: boolean,"game": string,"partner": string,"sets": Json }; Returns: string
                           },
"score_match":
{ Args: { "finished"?: boolean,"match": string,"sets": Json }; Returns: string
                           },
"score_problem":
{ Args: { "finished": boolean,"sets": Json }; Returns: string
                           },
"search_clubs":
{ Args: { "q": string }; Returns: {
              "id": number,"name": string,"partner": boolean,"town": string
            }[]
                           },
"search_home_areas":
{ Args: { "q": string }; Returns: {
              "id": number,"kind": Database["public"]['Enums']["area_kind"],"name": string,"parent": string
            }[]
                           },
"season_board":
{ Args: { "scope"?: string }; Returns: Json
                           },
"season_card":
{ Args: { "player": string }; Returns: Json
                           },
"season_coins_of":
{ Args: { "profile_handle"?: string }; Returns: Json
                           },
"season_courts":
{ Args: { "crews": (number)[],"season": string }; Returns: {
              "against": number,"crew": number,"pts": number
            }[]
                           },
"season_ending":
{ Args: { "only_new"?: boolean }; Returns: Json
                           },
"season_ending_seen":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"season_finish":
{ Args: { "which": string }; Returns: number
                           },
"season_group_counties":
{ Args: { "which": string }; Returns: undefined
                           },
"season_intro_seen":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"season_jobs":
{ Args: { "at"?: string }; Returns: number
                           },
"season_message":
{ Args: { "extra": Json,"note": string,"player": string }; Returns: Json
                           },
"season_prizes_from":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"season_ranks":
{ Args: { "for_table"?: number,"which": string }; Returns: {
              "new_clubs": number,"points": number,"rnk": number,"user_id": string
            }[]
                           },
"season_rebuild":
{ Args: { "player": string,"which": string }; Returns: undefined
                           },
"season_row":
{ Args: { "clubs": number,"place": number,"player": string,"points": number,"viewer": string }; Returns: Json
                           },
"season_scan_result":
{ Args: { "player": string,"scan": number }; Returns: Json
                           },
"season_seen":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"season_start":
{ Args: { "day": string }; Returns: string
                           },
"season_starts_on":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"season_table_of":
{ Args: { "player": string,"which": string }; Returns: number
                           },
"season_view":
{ Args: { "starts": string }; Returns: Json
                           },
"seasons_on":
{ Args: { "day"?: string }; Returns: boolean
                           },
"seed_standin_wardrobe":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"send_friend_request":
{ Args: { "target_handle": string }; Returns: string
                           },
"send_friend_request_core":
{ Args: { "target_handle": string }; Returns: string
                           },
"send_pushes":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"send_scan_reminders":
{ Args: { "at"?: string }; Returns: number
                           },
"set_account_hold":
{ Args: { "hold": boolean,"reason"?: string,"target_user": string }; Returns: undefined
                           },
"set_court_alerts":
{ Args: { "lat"?: number,"lng"?: number,"miles": number,"only_free": boolean,"only_new": boolean }; Returns: string
                           },
"set_crew_banner":
{ Args: { "colour": string }; Returns: string
                           },
"set_crew_initials":
{ Args: { "letters": string }; Returns: string
                           },
"set_crown_prize":
{ Args: { "club_slug": string,"offer": boolean,"prize_details"?: string,"prize_kind"?: string,"prize_title"?: string }; Returns: Json
                           },
"set_event_interest":
{ Args: { "event_kind": string,"lat"?: number,"lng"?: number,"wanted": boolean }; Returns: string
                           },
"set_game_guest":
{ Args: { "gets_spot": boolean,"guest": number }; Returns: string
                           },
"set_game_player":
{ Args: { "game": string,"has_spot": boolean,"player_handle": string }; Returns: string
                           },
"set_league_city":
{ Args: { "city": number,"turn_on": boolean }; Returns: string
                           },
"set_look_pictures":
{ Args: { "full_path": string,"head": string }; Returns: undefined
                           },
"set_note_pref":
{ Args: { "topic": string,"wanted": boolean }; Returns: undefined
                           },
"set_partner":
{ Args: { "active": boolean,"target_club": number }; Returns: undefined
                           },
"set_push_prefs":
{ Args: { "crown": boolean }; Returns: undefined
                           },
"set_showcase":
{ Args: { "badge_ids": (number)[] }; Returns: number
                           },
"set_usage_choice":
{ Args: { "wanted": boolean }; Returns: undefined
                           },
"sets_tally":
{ Args: { "finished": boolean,"sets": Json }; Returns: Record<string, unknown>
                           },
"sets_winner":
{ Args: { "finished": boolean,"sets": Json }; Returns: string
                           },
"setting_bool":
{ Args: { "fallback": boolean,"k": string }; Returns: boolean
                           },
"setting_int":
{ Args: { "fallback": number,"k": string }; Returns: number
                           },
"shop_state":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"showcase_for":
{ Args: { "player": string }; Returns: Json
                           },
"side_of":
{ Args: { "player": string,"target_match": string }; Returns: string
                           },
"slugify":
{ Args: { "input": string }; Returns: string
                           },
"soon_message":
{ Args: { "extra": Json,"note": string,"player": string }; Returns: Json
                           },
"staff_adjust_coins":
{ Args: { "amount": number,"target_user": string }; Returns: number
                           },
"staff_give_bundle":
{ Args: { "target_bundle": number,"target_user": string }; Returns: number
                           },
"staff_mark_codes_used":
{ Args: { "codes": (string)[],"target_reward": number }; Returns: number
                           },
"staff_session_ok":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"staff_set_club_plan":
{ Args: { "make_active": boolean,"plan_billing": string,"plan_tier": string,"target_club": number }; Returns: undefined
                           },
"staff_set_flagship":
{ Args: { "is_flagship": boolean,"target_club": number }; Returns: undefined
                           },
"staff_set_pro":
{ Args: { "target_user": string,"until": string }; Returns: Json
                           },
"staff_take_bundle":
{ Args: { "target_bundle": number }; Returns: undefined
                           },
"start_double_xp":
{ Args: { "as_staff_gift"?: boolean,"club_slug": string,"start_day"?: string }; Returns: Json
                           },
"start_league":
{ Args: { "target_league": number }; Returns: undefined
                           },
"start_match":
{ Args: { "against"?: (string)[],"partner": string,"rival"?: number }; Returns: Json
                           },
"stop_court_alerts":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"submit_claim":
{ Args: { "contact_name": string,"message"?: string,"phone"?: string,"role_at_club": string,"target_club": number,"work_email": string }; Returns: number
                           },
"submit_review":
{ Args: { "atmosphere"?: number,"body"?: string,"club_slug": string,"courts"?: number,"facilities"?: number,"overall": number,"played_month"?: string,"value_score"?: number }; Returns: Json
                           },
"submit_review_core":
{ Args: { "atmosphere"?: number,"body"?: string,"club_slug": string,"courts"?: number,"facilities"?: number,"overall": number,"played_month"?: string,"value_score"?: number }; Returns: Json
                           },
"suggest_county_neighbours":
{ Args: { "miles"?: number }; Returns: number
                           },
"suggest_match_time":
{ Args: { "club_slug": string,"match": string,"starts": string }; Returns: string
                           },
"swap_match_partner":
{ Args: { "match": string,"partner": string }; Returns: string
                           },
"sync_partner_from_plan":
{ Args: { "target_club": number }; Returns: undefined
                           },
"sync_place_quests":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"sync_player_progress":
{ Args: { "target_user": string }; Returns: undefined
                           },
"sync_player_progress_core":
{ Args: { "target_user": string }; Returns: undefined
                           },
"table_season":
{ Args: { "day": string }; Returns: string
                           },
"take_off_unowned":
{ Args: { "player": string }; Returns: undefined
                           },
"tap_event":
{ Args: { "event": string }; Returns: undefined
                           },
"tell_about_event":
{ Args: { "event": string }; Returns: number
                           },
"text_needs_review":
{ Args: { "t": string }; Returns: string
                           },
"tidy_crew":
{ Args: { "target_crew": number }; Returns: undefined
                           },
"uk_month":
{ Args: { "at"?: string }; Returns: string
                           },
"uk_month_end":
{ Args: { "month": string }; Returns: string
                           },
"unblock_player":
{ Args: { "target_handle": string }; Returns: boolean
                           },
"unread_notification_count":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"unregister_push_token":
{ Args: { "push_token": string }; Returns: undefined
                           },
"unseen_crown_win":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"usage_jobs":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"use_token_on_event":
{ Args: { "event": string }; Returns: string
                           },
"username_free":
{ Args: { "name": string }; Returns: boolean
                           },
"want_club":
{ Args: { "club_slug": string,"wanted"?: boolean }; Returns: Json
                           },
"week_streak":
{ Args: { "player": string }; Returns: number
                           },
"whats_on":
{ Args: { "find"?: string,"lat"?: number,"lng"?: number,"miles"?: number,"only_kind"?: string }; Returns: Json
                           }
          }
          Enums: {
            "area_kind": "country"|"region"|"county"|"city","badge_tier": "bronze"|"silver"|"gold","claim_status": "pending"|"approved"|"rejected"|"withdrawn","club_member_role": "owner"|"manager"|"staff","club_status": "unclaimed"|"claim_pending"|"claimed"|"hidden"|"closed"|"rejected","content_status": "live"|"held"|"removed","facility_category": "courts"|"format"|"facility"|"coaching"|"venue","location_precision": "exact"|"postcode"|"district"|"town","partner_status": "none"|"invited"|"active"|"paused","quest_cadence": "permanent"|"monthly"|"event"|"achievement","report_target": "review"|"reply"|"profile","scan_method": "location"|"staff","staff_role": "admin"|"editor"|"moderator"
          }
          CompositeTypes: {
            "quest_context": {
                        "home_point": unknown,"home_area": number | null,"home_county": number | null,"home_club": number | null,"friends": (string)[] | null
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
            "area_kind": ["country", "region", "county", "city"],"badge_tier": ["bronze", "silver", "gold"],"claim_status": ["pending", "approved", "rejected", "withdrawn"],"club_member_role": ["owner", "manager", "staff"],"club_status": ["unclaimed", "claim_pending", "claimed", "hidden", "closed", "rejected"],"content_status": ["live", "held", "removed"],"facility_category": ["courts", "format", "facility", "coaching", "venue"],"location_precision": ["exact", "postcode", "district", "town"],"partner_status": ["none", "invited", "active", "paused"],"quest_cadence": ["permanent", "monthly", "event", "achievement"],"report_target": ["review", "reply", "profile"],"scan_method": ["location", "staff"],"staff_role": ["admin", "editor", "moderator"]
          }
        }
} as const
