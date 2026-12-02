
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
            "areas": {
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
      foreignKeyName: "club_facilities_facility_id_fkey"
      columns: ["facility_id"]
isOneToOne: false
      referencedRelation: "facilities"
      referencedColumns: ["id"]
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
    }
                  ]
                },"clubs": {
                  Row: {
                    "address_line": string | null,"booking_url": string | null,"chappers_episode_url": string | null,"chappers_rating": number | null,"country_code": string,"courts_note": string | null,"created_at": string,"description": string | null,"google_place_id": string | null,"google_synced_at": string | null,"has_booking": boolean,"id": number,"indoor_courts": number | null,"instagram_handle": string | null,"location": unknown,"location_precision": Database["public"]['Enums']["location_precision"],"name": string,"on_chappers_tour": boolean,"osm_ref": string | null,"outdoor_courts": number | null,"partner_status": Database["public"]['Enums']["partner_status"],"postcode": string | null,"slug": string,"source": string,"status": Database["public"]['Enums']["club_status"],"tour_ref": string | null,"town": string | null,"updated_at": string,"website_url": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "address_line"?: string | null,"booking_url"?: string | null,"chappers_episode_url"?: string | null,"chappers_rating"?: number | null,"country_code"?: string,"courts_note"?: string | null,"created_at"?: string,"description"?: string | null,"google_place_id"?: string | null,"google_synced_at"?: string | null,"has_booking"?: boolean,"id"?: never,"indoor_courts"?: number | null,"instagram_handle"?: string | null,"location": unknown,"location_precision"?: Database["public"]['Enums']["location_precision"],"name": string,"on_chappers_tour"?: boolean,"osm_ref"?: string | null,"outdoor_courts"?: number | null,"partner_status"?: Database["public"]['Enums']["partner_status"],"postcode"?: string | null,"slug": string,"source"?: string,"status"?: Database["public"]['Enums']["club_status"],"tour_ref"?: string | null,"town"?: string | null,"updated_at"?: string,"website_url"?: string | null
                  }
                  Update: {
                    "address_line"?: string | null,"booking_url"?: string | null,"chappers_episode_url"?: string | null,"chappers_rating"?: number | null,"country_code"?: string,"courts_note"?: string | null,"created_at"?: string,"description"?: string | null,"google_place_id"?: string | null,"google_synced_at"?: string | null,"has_booking"?: boolean,"id"?: never,"indoor_courts"?: number | null,"instagram_handle"?: string | null,"location"?: unknown,"location_precision"?: Database["public"]['Enums']["location_precision"],"name"?: string,"on_chappers_tour"?: boolean,"osm_ref"?: string | null,"outdoor_courts"?: number | null,"partner_status"?: Database["public"]['Enums']["partner_status"],"postcode"?: string | null,"slug"?: string,"source"?: string,"status"?: Database["public"]['Enums']["club_status"],"tour_ref"?: string | null,"town"?: string | null,"updated_at"?: string,"website_url"?: string | null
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
                },"profiles": {
                  Row: {
                    "avatar_path": string | null,"bio": string | null,"created_at": string,"display_name": string | null,"handle": string | null,"home_area_id": number | null,"id": string,"is_public": boolean,"phone_verified_at": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "avatar_path"?: string | null,"bio"?: string | null,"created_at"?: string,"display_name"?: string | null,"handle"?: string | null,"home_area_id"?: number | null,"id": string,"is_public"?: boolean,"phone_verified_at"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "avatar_path"?: string | null,"bio"?: string | null,"created_at"?: string,"display_name"?: string | null,"handle"?: string | null,"home_area_id"?: number | null,"id"?: string,"is_public"?: boolean,"phone_verified_at"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "profiles_home_area_fk"
      columns: ["home_area_id"]
isOneToOne: false
      referencedRelation: "areas"
      referencedColumns: ["id"]
    }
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
                }
          }
          Views: {
            "club_map_pins": {
                  Row: {
                    "areas": (string)[] | null,"chappers_rating": number | null,"facilities": (string)[] | null,"has_booking": boolean,"id": number,"indoor_courts": number | null,"lat": number | null,"lng": number | null,"location_precision": Database["public"]['Enums']["location_precision"],"name": string,"on_chappers_tour": boolean,"outdoor_courts": number | null,"partner_status": Database["public"]['Enums']["partner_status"],"slug": string,"status": Database["public"]['Enums']["club_status"],"total_courts": number | null,"town": string | null
                  }
                  ComputedFields: never
                  Insert: {
                           "areas"?: never,"chappers_rating"?: number | null,"facilities"?: never,"has_booking"?: boolean | null,"id"?: number | null,"indoor_courts"?: number | null,"lat"?: never,"lng"?: never,"location_precision"?: Database["public"]['Enums']["location_precision"] | null,"name"?: string | null,"on_chappers_tour"?: boolean | null,"outdoor_courts"?: number | null,"partner_status"?: Database["public"]['Enums']["partner_status"] | null,"slug"?: string | null,"status"?: Database["public"]['Enums']["club_status"] | null,"total_courts"?: never,"town"?: string | null
                         }
                        Update: {
                           "areas"?: never,"chappers_rating"?: number | null,"facilities"?: never,"has_booking"?: boolean | null,"id"?: number | null,"indoor_courts"?: number | null,"lat"?: never,"lng"?: never,"location_precision"?: Database["public"]['Enums']["location_precision"] | null,"name"?: string | null,"on_chappers_tour"?: boolean | null,"outdoor_courts"?: number | null,"partner_status"?: Database["public"]['Enums']["partner_status"] | null,"slug"?: string | null,"status"?: Database["public"]['Enums']["club_status"] | null,"total_courts"?: never,"town"?: string | null
                         }
                        Relationships: [
                    
                  ]
                }
          }
          Functions: {
            "club_is_listed":
{ Args: { "s": Database["public"]['Enums']["club_status"] }; Returns: boolean
                           },
"clubs_near":
{ Args: { "lat": number,"lng": number,"radius_m"?: number }; Returns: {
              "distance_m": number,"id": number,"name": string,"slug": string,"town": string
            }[]
                           },
"has_staff_role":
{ Args: { "wanted"?: (Database["public"]['Enums']["staff_role"])[] }; Returns: boolean
                           },
"import_clubs":
{ Args: { "rows": Json }; Returns: Json
                           },
"is_admin":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"is_club_member":
{ Args: { "target_club": number }; Returns: boolean
                           },
"link_club_areas_by_boundary":
{ Args: { "target_club": number }; Returns: undefined
                           },
"review_clubs":
{ Args: { "decision": Database["public"]['Enums']["club_status"],"ids": (number)[] }; Returns: number
                           },
"slugify":
{ Args: { "input": string }; Returns: string
                           }
          }
          Enums: {
            "area_kind": "country"|"region"|"county"|"city","club_member_role": "owner"|"manager"|"staff","club_status": "unclaimed"|"claim_pending"|"claimed"|"hidden"|"closed"|"rejected","facility_category": "courts"|"format"|"facility"|"coaching","location_precision": "exact"|"postcode"|"district"|"town","partner_status": "none"|"invited"|"active"|"paused","staff_role": "admin"|"editor"|"moderator"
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
            "area_kind": ["country", "region", "county", "city"],"club_member_role": ["owner", "manager", "staff"],"club_status": ["unclaimed", "claim_pending", "claimed", "hidden", "closed", "rejected"],"facility_category": ["courts", "format", "facility", "coaching"],"location_precision": ["exact", "postcode", "district", "town"],"partner_status": ["none", "invited", "active", "paused"],"staff_role": ["admin", "editor", "moderator"]
          }
        }
} as const
