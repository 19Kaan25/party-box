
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
            "activity_word_events": {
                  Row: {
                    "created_at": string,"difficulty": number,"id": number,"limit_ms": number,"ms": number,"open": boolean,"outcome": string,"type": string,"word": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"difficulty": number,"id"?: never,"limit_ms": number,"ms": number,"open"?: boolean,"outcome": string,"type": string,"word": string
                  }
                  Update: {
                    "created_at"?: string,"difficulty"?: number,"id"?: never,"limit_ms"?: number,"ms"?: number,"open"?: boolean,"outcome"?: string,"type"?: string,"word"?: string
                  }
                  Relationships: [
                    
                  ]
                },"friendships": {
                  Row: {
                    "created_at": string,"requested_by": string,"responded_at": string | null,"status": Database["public"]['Enums']["friendship_status"],"user_high": string,"user_low": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"requested_by": string,"responded_at"?: string | null,"status"?: Database["public"]['Enums']["friendship_status"],"user_high": string,"user_low": string
                  }
                  Update: {
                    "created_at"?: string,"requested_by"?: string,"responded_at"?: string | null,"status"?: Database["public"]['Enums']["friendship_status"],"user_high"?: string,"user_low"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "friendships_requested_by_fkey"
      columns: ["requested_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "friendships_user_high_fkey"
      columns: ["user_high"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "friendships_user_low_fkey"
      columns: ["user_low"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"game_events": {
                  Row: {
                    "actor_id": string,"created_at": string,"game_id": string,"id": number,"kind": string,"payload": NonNullable<Json>,"round_no": number,"target_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "actor_id": string,"created_at"?: string,"game_id": string,"id"?: number,"kind": string,"payload"?: NonNullable<Json>,"round_no": number,"target_id"?: string | null
                  }
                  Update: {
                    "actor_id"?: string,"created_at"?: string,"game_id"?: string,"id"?: number,"kind"?: string,"payload"?: NonNullable<Json>,"round_no"?: number,"target_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "game_events_actor_id_fkey"
      columns: ["actor_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "game_events_game_id_fkey"
      columns: ["game_id"]
isOneToOne: false
      referencedRelation: "games"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "game_events_target_id_fkey"
      columns: ["target_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"games": {
                  Row: {
                    "config": NonNullable<Json>,"ended_at": string | null,"game_key": Database["public"]['Enums']["game_key"],"id": string,"lobby_id": string,"phase": string,"phase_deadline": string | null,"phase_started_at": string,"round_no": number,"started_at": string,"state": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "config"?: NonNullable<Json>,"ended_at"?: string | null,"game_key": Database["public"]['Enums']["game_key"],"id"?: string,"lobby_id": string,"phase": string,"phase_deadline"?: string | null,"phase_started_at"?: string,"round_no"?: number,"started_at"?: string,"state"?: NonNullable<Json>
                  }
                  Update: {
                    "config"?: NonNullable<Json>,"ended_at"?: string | null,"game_key"?: Database["public"]['Enums']["game_key"],"id"?: string,"lobby_id"?: string,"phase"?: string,"phase_deadline"?: string | null,"phase_started_at"?: string,"round_no"?: number,"started_at"?: string,"state"?: NonNullable<Json>
                  }
                  Relationships: [
                    {
      foreignKeyName: "games_lobby_id_fkey"
      columns: ["lobby_id"]
isOneToOne: false
      referencedRelation: "lobbies"
      referencedColumns: ["id"]
    }
                  ]
                },"heartbeat": {
                  Row: {
                    "id": number,"pinged_at": string,"source": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: number,"pinged_at"?: string,"source"?: string | null
                  }
                  Update: {
                    "id"?: number,"pinged_at"?: string,"source"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"lobbies": {
                  Row: {
                    "closed_at": string | null,"code": string,"created_at": string,"current_game": Database["public"]['Enums']["game_key"] | null,"global_leaderboard": boolean,"host_claimed_at": string,"host_id": string,"id": string,"last_activity_at": string,"legacy_state": NonNullable<Json>,"status": Database["public"]['Enums']["lobby_status"]
                  }
                  ComputedFields: never
                  Insert: {
                    "closed_at"?: string | null,"code": string,"created_at"?: string,"current_game"?: Database["public"]['Enums']["game_key"] | null,"global_leaderboard"?: boolean,"host_claimed_at"?: string,"host_id": string,"id"?: string,"last_activity_at"?: string,"legacy_state"?: NonNullable<Json>,"status"?: Database["public"]['Enums']["lobby_status"]
                  }
                  Update: {
                    "closed_at"?: string | null,"code"?: string,"created_at"?: string,"current_game"?: Database["public"]['Enums']["game_key"] | null,"global_leaderboard"?: boolean,"host_claimed_at"?: string,"host_id"?: string,"id"?: string,"last_activity_at"?: string,"legacy_state"?: NonNullable<Json>,"status"?: Database["public"]['Enums']["lobby_status"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "lobbies_host_id_fkey"
      columns: ["host_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"lobby_handoffs": {
                  Row: {
                    "created_at": string,"token": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"token"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"token"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "lobby_handoffs_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"lobby_invites": {
                  Row: {
                    "created_at": string,"from_user": string,"id": string,"lobby_id": string,"to_user": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"from_user": string,"id"?: string,"lobby_id": string,"to_user": string
                  }
                  Update: {
                    "created_at"?: string,"from_user"?: string,"id"?: string,"lobby_id"?: string,"to_user"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "lobby_invites_from_user_fkey"
      columns: ["from_user"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "lobby_invites_lobby_id_fkey"
      columns: ["lobby_id"]
isOneToOne: false
      referencedRelation: "lobbies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "lobby_invites_to_user_fkey"
      columns: ["to_user"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"lobby_join_requests": {
                  Row: {
                    "created_at": string,"from_user": string,"id": string,"lobby_id": string,"to_user": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"from_user": string,"id"?: string,"lobby_id": string,"to_user": string
                  }
                  Update: {
                    "created_at"?: string,"from_user"?: string,"id"?: string,"lobby_id"?: string,"to_user"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "lobby_join_requests_from_user_fkey"
      columns: ["from_user"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "lobby_join_requests_lobby_id_fkey"
      columns: ["lobby_id"]
isOneToOne: false
      referencedRelation: "lobbies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "lobby_join_requests_to_user_fkey"
      columns: ["to_user"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"lobby_members": {
                  Row: {
                    "display_name": string,"joined_at": string,"left_at": string | null,"lobby_id": string,"score": number,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "display_name": string,"joined_at"?: string,"left_at"?: string | null,"lobby_id": string,"score"?: number,"user_id": string
                  }
                  Update: {
                    "display_name"?: string,"joined_at"?: string,"left_at"?: string | null,"lobby_id"?: string,"score"?: number,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "lobby_members_lobby_id_fkey"
      columns: ["lobby_id"]
isOneToOne: false
      referencedRelation: "lobbies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "lobby_members_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"login_attempts": {
                  Row: {
                    "failures": number,"since": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "failures"?: number,"since"?: string,"user_id": string
                  }
                  Update: {
                    "failures"?: number,"since"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "login_attempts_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"player_secrets": {
                  Row: {
                    "created_at": string,"game_id": string,"payload": NonNullable<Json>,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"game_id": string,"payload": NonNullable<Json>,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"game_id"?: string,"payload"?: NonNullable<Json>,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "player_secrets_game_id_fkey"
      columns: ["game_id"]
isOneToOne: false
      referencedRelation: "games"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "player_secrets_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "avatar_path": string | null,"created_at": string,"discriminator": string | null,"display_name": string,"id": string,"updated_at": string,"username": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "avatar_path"?: string | null,"created_at"?: string,"discriminator"?: string | null,"display_name": string,"id": string,"updated_at"?: string,"username"?: string | null
                  }
                  Update: {
                    "avatar_path"?: string | null,"created_at"?: string,"discriminator"?: string | null,"display_name"?: string,"id"?: string,"updated_at"?: string,"username"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"push_subscriptions": {
                  Row: {
                    "auth": string,"created_at": string,"endpoint": string,"id": string,"p256dh": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "auth": string,"created_at"?: string,"endpoint": string,"id"?: string,"p256dh": string,"user_id": string
                  }
                  Update: {
                    "auth"?: string,"created_at"?: string,"endpoint"?: string,"id"?: string,"p256dh"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "push_subscriptions_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"round_submissions": {
                  Row: {
                    "game_id": string,"payload": NonNullable<Json>,"round_no": number,"submitted_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "game_id": string,"payload": NonNullable<Json>,"round_no": number,"submitted_at"?: string,"user_id": string
                  }
                  Update: {
                    "game_id"?: string,"payload"?: NonNullable<Json>,"round_no"?: number,"submitted_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "round_submissions_game_id_fkey"
      columns: ["game_id"]
isOneToOne: false
      referencedRelation: "games"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "round_submissions_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"user_status": {
                  Row: {
                    "current_lobby_id": string | null,"last_seen_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "current_lobby_id"?: string | null,"last_seen_at"?: string,"user_id": string
                  }
                  Update: {
                    "current_lobby_id"?: string | null,"last_seen_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "user_status_current_lobby_id_fkey"
      columns: ["current_lobby_id"]
isOneToOne: false
      referencedRelation: "lobbies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "user_status_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "begin_lobby_handoff":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"claim_host":
{ Args: { "p_lobby": string }; Returns: undefined
                           },
"create_lobby":
{ Args: { "p_display_name": string }; Returns: Json
                           },
"decline_invite":
{ Args: { "p_invite": string }; Returns: undefined
                           },
"delete_push_subscription":
{ Args: { "p_endpoint": string }; Returns: undefined
                           },
"find_profile_by_handle":
{ Args: { "p_discriminator": string,"p_username": string }; Returns: {
              "avatar_path": string,"discriminator": string,"display_name": string,"id": string,"username": string
            }[]
                           },
"finish_lobby_handoff":
{ Args: { "p_token": string }; Returns: undefined
                           },
"gen_lobby_code":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"go_offline":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"invite_friend_to_lobby":
{ Args: { "p_lobby": string,"p_to_user": string }; Returns: Json
                           },
"is_game_member":
{ Args: { "p_game": string }; Returns: boolean
                           },
"is_lobby_member":
{ Args: { "p_lobby": string }; Returns: boolean
                           },
"join_lobby":
{ Args: { "p_code": string,"p_display_name": string }; Returns: Json
                           },
"kick_member":
{ Args: { "p_lobby": string,"p_target_user": string }; Returns: undefined
                           },
"leave_current_lobby_internal":
{ Args: { "p_except_lobby"?: string }; Returns: undefined
                           },
"leave_lobby":
{ Args: { "p_lobby": string }; Returns: undefined
                           },
"leave_lobby_internal":
{ Args: { "p_lobby": string,"p_user": string }; Returns: undefined
                           },
"legacy_apply_patch":
{ Args: { "p_lobby": string,"p_patch": Json }; Returns: undefined
                           },
"legacy_resolve_op":
{ Args: { "p_current": Json,"p_val": Json }; Returns: Json
                           },
"list_friends":
{ Args: Record<PropertyKey, never>; Returns: {
              "avatar_path": string,"direction": string,"discriminator": string,"display_name": string,"id": string,"in_lobby": boolean,"last_seen_at": string,"online": boolean,"status": Database["public"]['Enums']["friendship_status"],"username": string
            }[]
                           },
"list_my_invites":
{ Args: Record<PropertyKey, never>; Returns: {
              "avatar_path": string,"created_at": string,"discriminator": string,"display_name": string,"from_user": string,"id": string,"lobby_code": string,"username": string
            }[]
                           },
"list_my_join_requests":
{ Args: Record<PropertyKey, never>; Returns: {
              "avatar_path": string,"created_at": string,"discriminator": string,"display_name": string,"from_user": string,"id": string,"username": string
            }[]
                           },
"list_recent_players":
{ Args: Record<PropertyKey, never>; Returns: {
              "avatar_path": string,"discriminator": string,"display_name": string,"id": string,"last_played_at": string,"username": string
            }[]
                           },
"log_activity_word":
{ Args: { "p_difficulty": number,"p_limit_ms": number,"p_lobby_code": string,"p_ms": number,"p_open": boolean,"p_outcome": string,"p_type": string,"p_word": string }; Returns: undefined
                           },
"login_email":
{ Args: { "p_discriminator": string,"p_password": string,"p_username": string }; Returns: string
                           },
"promote_host":
{ Args: { "p_lobby": string,"p_target_user": string }; Returns: undefined
                           },
"purge_stale_anonymous_users":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"remove_friend":
{ Args: { "p_other": string }; Returns: undefined
                           },
"request_to_join_lobby":
{ Args: { "p_to_user": string }; Returns: Json
                           },
"respond_friend_request":
{ Args: { "p_accept": boolean,"p_other": string }; Returns: Json
                           },
"respond_join_request":
{ Args: { "p_accept": boolean,"p_request": string }; Returns: undefined
                           },
"save_push_subscription":
{ Args: { "p_auth": string,"p_endpoint": string,"p_p256dh": string }; Returns: undefined
                           },
"send_friend_request":
{ Args: { "p_discriminator": string,"p_username": string }; Returns: Json
                           },
"sentinel_host_profile_id":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"server_now":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"set_account_email":
{ Args: { "p_email": string }; Returns: string
                           },
"set_username":
{ Args: { "p_username": string }; Returns: Json
                           },
"shares_lobby_with":
{ Args: { "p_user": string }; Returns: boolean
                           },
"submission_window_open":
{ Args: { "p_game": string,"p_round": number }; Returns: boolean
                           },
"touch_presence":
{ Args: { "p_lobby"?: string }; Returns: undefined
                           }
          }
          Enums: {
            "friendship_status": "pending"|"accepted","game_key": "imposter"|"werwolf"|"codenames"|"wer_bin_ich"|"stadt_land_fluss"|"finto"|"activity"|"tabu"|"jeopardy","lobby_status": "waiting"|"in_progress"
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
            "friendship_status": ["pending", "accepted"],"game_key": ["imposter", "werwolf", "codenames", "wer_bin_ich", "stadt_land_fluss", "finto", "activity", "tabu", "jeopardy"],"lobby_status": ["waiting", "in_progress"]
          }
        }
} as const
