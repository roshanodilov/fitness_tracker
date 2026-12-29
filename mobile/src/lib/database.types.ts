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
            "athlete_profiles": {
                  Row: {
                    "birth_date": string | null,"experience": string,"goal": Database["public"]['Enums']["athlete_goal"] | null,"height_cm": number | null,"id": string,"injuries": string
                  }
                  ComputedFields: never
                  Insert: {
                    "birth_date"?: string | null,"experience"?: string,"goal"?: Database["public"]['Enums']["athlete_goal"] | null,"height_cm"?: number | null,"id": string,"injuries"?: string
                  }
                  Update: {
                    "birth_date"?: string | null,"experience"?: string,"goal"?: Database["public"]['Enums']["athlete_goal"] | null,"height_cm"?: number | null,"id"?: string,"injuries"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "athlete_profiles_id_fkey"
      columns: ["id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"body_weights": {
                  Row: {
                    "athlete_id": string,"day": string,"kg": number
                  }
                  ComputedFields: never
                  Insert: {
                    "athlete_id"?: string,"day": string,"kg": number
                  }
                  Update: {
                    "athlete_id"?: string,"day"?: string,"kg"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "body_weights_athlete_id_fkey"
      columns: ["athlete_id"]
isOneToOne: false
      referencedRelation: "athlete_profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"coach_athletes": {
                  Row: {
                    "athlete_id": string,"coach_id": string,"end_reason": string | null,"ended_at": string | null,"ended_by": string | null,"id": string,"is_trial": boolean,"started_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "athlete_id": string,"coach_id": string,"end_reason"?: string | null,"ended_at"?: string | null,"ended_by"?: string | null,"id"?: string,"is_trial"?: boolean,"started_at"?: string
                  }
                  Update: {
                    "athlete_id"?: string,"coach_id"?: string,"end_reason"?: string | null,"ended_at"?: string | null,"ended_by"?: string | null,"id"?: string,"is_trial"?: boolean,"started_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "coach_athletes_athlete_id_fkey"
      columns: ["athlete_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "coach_athletes_coach_id_fkey"
      columns: ["coach_id"]
isOneToOne: false
      referencedRelation: "coach_profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "coach_athletes_ended_by_fkey"
      columns: ["ended_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"coach_profiles": {
                  Row: {
                    "bio": string,"id": string,"price_month": number | null,"price_session": number | null,"price_trial": number | null,"rating_avg": number | null,"rating_count": number,"specialties": (string)[],"years_experience": number
                  }
                  ComputedFields: never
                  Insert: {
                    "bio"?: string,"id": string,"price_month"?: number | null,"price_session"?: number | null,"price_trial"?: number | null,"rating_avg"?: number | null,"rating_count"?: number,"specialties"?: (string)[],"years_experience"?: number
                  }
                  Update: {
                    "bio"?: string,"id"?: string,"price_month"?: number | null,"price_session"?: number | null,"price_trial"?: number | null,"rating_avg"?: number | null,"rating_count"?: number,"specialties"?: (string)[],"years_experience"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "coach_profiles_id_fkey"
      columns: ["id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"coach_requests": {
                  Row: {
                    "athlete_id": string,"coach_id": string,"created_at": string,"decided_at": string | null,"goal": Database["public"]['Enums']["athlete_goal"],"id": string,"kind": Database["public"]['Enums']["request_kind"],"message": string,"status": Database["public"]['Enums']["request_status"]
                  }
                  ComputedFields: never
                  Insert: {
                    "athlete_id"?: string,"coach_id": string,"created_at"?: string,"decided_at"?: string | null,"goal": Database["public"]['Enums']["athlete_goal"],"id"?: string,"kind": Database["public"]['Enums']["request_kind"],"message"?: string,"status"?: Database["public"]['Enums']["request_status"]
                  }
                  Update: {
                    "athlete_id"?: string,"coach_id"?: string,"created_at"?: string,"decided_at"?: string | null,"goal"?: Database["public"]['Enums']["athlete_goal"],"id"?: string,"kind"?: Database["public"]['Enums']["request_kind"],"message"?: string,"status"?: Database["public"]['Enums']["request_status"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "coach_requests_athlete_id_fkey"
      columns: ["athlete_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "coach_requests_coach_id_fkey"
      columns: ["coach_id"]
isOneToOne: false
      referencedRelation: "coach_profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"coach_reviews": {
                  Row: {
                    "athlete_id": string,"body": string,"coach_id": string,"created_at": string,"rating": number
                  }
                  ComputedFields: never
                  Insert: {
                    "athlete_id"?: string,"body"?: string,"coach_id": string,"created_at"?: string,"rating": number
                  }
                  Update: {
                    "athlete_id"?: string,"body"?: string,"coach_id"?: string,"created_at"?: string,"rating"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "coach_reviews_athlete_id_fkey"
      columns: ["athlete_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "coach_reviews_coach_id_fkey"
      columns: ["coach_id"]
isOneToOne: false
      referencedRelation: "coach_profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"daily_activity": {
                  Row: {
                    "active_kcal": number,"athlete_id": string,"day": string,"steps": number,"water_ml": number
                  }
                  ComputedFields: never
                  Insert: {
                    "active_kcal"?: number,"athlete_id"?: string,"day": string,"steps"?: number,"water_ml"?: number
                  }
                  Update: {
                    "active_kcal"?: number,"athlete_id"?: string,"day"?: string,"steps"?: number,"water_ml"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "daily_activity_athlete_id_fkey"
      columns: ["athlete_id"]
isOneToOne: false
      referencedRelation: "athlete_profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"daily_targets": {
                  Row: {
                    "athlete_id": string,"carbs": number | null,"fat": number | null,"kcal": number | null,"protein": number | null,"steps": number,"water_ml": number
                  }
                  ComputedFields: never
                  Insert: {
                    "athlete_id": string,"carbs"?: number | null,"fat"?: number | null,"kcal"?: number | null,"protein"?: number | null,"steps"?: number,"water_ml"?: number
                  }
                  Update: {
                    "athlete_id"?: string,"carbs"?: number | null,"fat"?: number | null,"kcal"?: number | null,"protein"?: number | null,"steps"?: number,"water_ml"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "daily_targets_athlete_id_fkey"
      columns: ["athlete_id"]
isOneToOne: true
      referencedRelation: "athlete_profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"exercises": {
                  Row: {
                    "breathing": string,"coach_id": string,"created_at": string,"default_reps": number,"default_sets": number,"default_weight": number,"id": string,"is_custom": boolean,"mistakes": (string)[],"muscle_group": Database["public"]['Enums']["muscle_group"],"muscles": string,"name": string,"technique": (string)[],"unit": Database["public"]['Enums']["exercise_unit"],"video_url": string
                  }
                  ComputedFields: never
                  Insert: {
                    "breathing"?: string,"coach_id"?: string,"created_at"?: string,"default_reps"?: number,"default_sets"?: number,"default_weight"?: number,"id"?: string,"is_custom"?: boolean,"mistakes"?: (string)[],"muscle_group": Database["public"]['Enums']["muscle_group"],"muscles"?: string,"name": string,"technique"?: (string)[],"unit"?: Database["public"]['Enums']["exercise_unit"],"video_url"?: string
                  }
                  Update: {
                    "breathing"?: string,"coach_id"?: string,"created_at"?: string,"default_reps"?: number,"default_sets"?: number,"default_weight"?: number,"id"?: string,"is_custom"?: boolean,"mistakes"?: (string)[],"muscle_group"?: Database["public"]['Enums']["muscle_group"],"muscles"?: string,"name"?: string,"technique"?: (string)[],"unit"?: Database["public"]['Enums']["exercise_unit"],"video_url"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "exercises_coach_id_fkey"
      columns: ["coach_id"]
isOneToOne: false
      referencedRelation: "coach_profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"goals": {
                  Row: {
                    "athlete_id": string,"coach_id": string | null,"created_at": string,"deadline": string | null,"exercise_id": string | null,"id": string,"metric": Database["public"]['Enums']["goal_metric"],"name": string,"start_value": number,"target_value": number
                  }
                  ComputedFields: never
                  Insert: {
                    "athlete_id": string,"coach_id"?: string | null,"created_at"?: string,"deadline"?: string | null,"exercise_id"?: string | null,"id"?: string,"metric": Database["public"]['Enums']["goal_metric"],"name": string,"start_value": number,"target_value": number
                  }
                  Update: {
                    "athlete_id"?: string,"coach_id"?: string | null,"created_at"?: string,"deadline"?: string | null,"exercise_id"?: string | null,"id"?: string,"metric"?: Database["public"]['Enums']["goal_metric"],"name"?: string,"start_value"?: number,"target_value"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "goals_athlete_id_fkey"
      columns: ["athlete_id"]
isOneToOne: false
      referencedRelation: "athlete_profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "goals_coach_id_fkey"
      columns: ["coach_id"]
isOneToOne: false
      referencedRelation: "coach_profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "goals_exercise_id_fkey"
      columns: ["exercise_id"]
isOneToOne: false
      referencedRelation: "exercises"
      referencedColumns: ["id"]
    }
                  ]
                },"meals": {
                  Row: {
                    "athlete_id": string,"carbs": number,"created_at": string,"day": string,"fat": number,"id": string,"kcal": number,"kind": Database["public"]['Enums']["meal_kind"],"name": string,"protein": number
                  }
                  ComputedFields: never
                  Insert: {
                    "athlete_id"?: string,"carbs"?: number,"created_at"?: string,"day": string,"fat"?: number,"id"?: string,"kcal": number,"kind": Database["public"]['Enums']["meal_kind"],"name": string,"protein"?: number
                  }
                  Update: {
                    "athlete_id"?: string,"carbs"?: number,"created_at"?: string,"day"?: string,"fat"?: number,"id"?: string,"kcal"?: number,"kind"?: Database["public"]['Enums']["meal_kind"],"name"?: string,"protein"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "meals_athlete_id_fkey"
      columns: ["athlete_id"]
isOneToOne: false
      referencedRelation: "athlete_profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"messages": {
                  Row: {
                    "athlete_id": string,"body": string,"coach_id": string,"created_at": string,"id": string,"read_at": string | null,"sender_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "athlete_id": string,"body": string,"coach_id": string,"created_at"?: string,"id"?: string,"read_at"?: string | null,"sender_id"?: string
                  }
                  Update: {
                    "athlete_id"?: string,"body"?: string,"coach_id"?: string,"created_at"?: string,"id"?: string,"read_at"?: string | null,"sender_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "messages_athlete_id_fkey"
      columns: ["athlete_id"]
isOneToOne: false
      referencedRelation: "athlete_profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "messages_coach_id_fkey"
      columns: ["coach_id"]
isOneToOne: false
      referencedRelation: "coach_profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "messages_sender_id_fkey"
      columns: ["sender_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"payment_terms": {
                  Row: {
                    "athlete_id": string,"coach_id": string,"plan": Database["public"]['Enums']["payment_plan"],"price": number
                  }
                  ComputedFields: never
                  Insert: {
                    "athlete_id": string,"coach_id"?: string,"plan"?: Database["public"]['Enums']["payment_plan"],"price": number
                  }
                  Update: {
                    "athlete_id"?: string,"coach_id"?: string,"plan"?: Database["public"]['Enums']["payment_plan"],"price"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "payment_terms_athlete_id_fkey"
      columns: ["athlete_id"]
isOneToOne: false
      referencedRelation: "athlete_profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payment_terms_coach_id_fkey"
      columns: ["coach_id"]
isOneToOne: false
      referencedRelation: "coach_profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"payments": {
                  Row: {
                    "amount": number,"athlete_id": string,"coach_id": string,"created_at": string,"id": string,"method": Database["public"]['Enums']["payment_method"],"paid_at": string,"period_from": string | null,"period_until": string | null,"plan": Database["public"]['Enums']["payment_plan"],"sessions": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"athlete_id": string,"coach_id"?: string,"created_at"?: string,"id"?: string,"method": Database["public"]['Enums']["payment_method"],"paid_at"?: string,"period_from"?: string | null,"period_until"?: string | null,"plan": Database["public"]['Enums']["payment_plan"],"sessions"?: number | null
                  }
                  Update: {
                    "amount"?: number,"athlete_id"?: string,"coach_id"?: string,"created_at"?: string,"id"?: string,"method"?: Database["public"]['Enums']["payment_method"],"paid_at"?: string,"period_from"?: string | null,"period_until"?: string | null,"plan"?: Database["public"]['Enums']["payment_plan"],"sessions"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "payments_athlete_id_fkey"
      columns: ["athlete_id"]
isOneToOne: false
      referencedRelation: "athlete_profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payments_coach_id_fkey"
      columns: ["coach_id"]
isOneToOne: false
      referencedRelation: "coach_profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"profile_photos": {
                  Row: {
                    "id": string,"photo": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "id": string,"photo": string,"updated_at"?: string
                  }
                  Update: {
                    "id"?: string,"photo"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "profile_photos_id_fkey"
      columns: ["id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"profile_private": {
                  Row: {
                    "id": string,"phone": string,"reviewed_at": string | null,"reviewed_by": string | null,"signup_note": string,"telegram": string,"wants_role": Database["public"]['Enums']["app_role"]
                  }
                  ComputedFields: never
                  Insert: {
                    "id": string,"phone"?: string,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"signup_note"?: string,"telegram"?: string,"wants_role"?: Database["public"]['Enums']["app_role"]
                  }
                  Update: {
                    "id"?: string,"phone"?: string,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"signup_note"?: string,"telegram"?: string,"wants_role"?: Database["public"]['Enums']["app_role"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "profile_private_id_fkey"
      columns: ["id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "profile_private_reviewed_by_fkey"
      columns: ["reviewed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "created_at": string,"full_name": string,"id": string,"is_owner": boolean,"role": Database["public"]['Enums']["app_role"] | null,"status": Database["public"]['Enums']["access_status"],"trains": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"full_name": string,"id": string,"is_owner"?: boolean,"role"?: Database["public"]['Enums']["app_role"] | null,"status"?: Database["public"]['Enums']["access_status"],"trains"?: boolean
                  }
                  Update: {
                    "created_at"?: string,"full_name"?: string,"id"?: string,"is_owner"?: boolean,"role"?: Database["public"]['Enums']["app_role"] | null,"status"?: Database["public"]['Enums']["access_status"],"trains"?: boolean
                  }
                  Relationships: [
                    
                  ]
                },"program_exercises": {
                  Row: {
                    "coach_id": string,"exercise_id": string,"id": string,"position": number,"program_id": string,"reps": number,"sets": number,"weight": number
                  }
                  ComputedFields: never
                  Insert: {
                    "coach_id"?: string,"exercise_id": string,"id"?: string,"position": number,"program_id": string,"reps": number,"sets": number,"weight"?: number
                  }
                  Update: {
                    "coach_id"?: string,"exercise_id"?: string,"id"?: string,"position"?: number,"program_id"?: string,"reps"?: number,"sets"?: number,"weight"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "program_exercises_exercise_id_coach_id_fkey"
      columns: ["exercise_id","coach_id"]
isOneToOne: false
      referencedRelation: "exercises"
      referencedColumns: ["id","coach_id"]
    },{
      foreignKeyName: "program_exercises_program_id_coach_id_fkey"
      columns: ["program_id","coach_id"]
isOneToOne: false
      referencedRelation: "programs"
      referencedColumns: ["id","coach_id"]
    }
                  ]
                },"programs": {
                  Row: {
                    "coach_id": string,"created_at": string,"id": string,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "coach_id"?: string,"created_at"?: string,"id"?: string,"name": string
                  }
                  Update: {
                    "coach_id"?: string,"created_at"?: string,"id"?: string,"name"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "programs_coach_id_fkey"
      columns: ["coach_id"]
isOneToOne: false
      referencedRelation: "coach_profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"reminder_logs": {
                  Row: {
                    "athlete_id": string,"day": string,"reminder_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "athlete_id"?: string,"day": string,"reminder_id": string
                  }
                  Update: {
                    "athlete_id"?: string,"day"?: string,"reminder_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "reminder_logs_reminder_id_athlete_id_fkey"
      columns: ["reminder_id","athlete_id"]
isOneToOne: false
      referencedRelation: "reminders"
      referencedColumns: ["id","athlete_id"]
    }
                  ]
                },"reminders": {
                  Row: {
                    "at_time": string,"athlete_id": string,"enabled": boolean,"id": string,"kind": Database["public"]['Enums']["reminder_kind"],"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "at_time": string,"athlete_id"?: string,"enabled"?: boolean,"id"?: string,"kind": Database["public"]['Enums']["reminder_kind"],"name": string
                  }
                  Update: {
                    "at_time"?: string,"athlete_id"?: string,"enabled"?: boolean,"id"?: string,"kind"?: Database["public"]['Enums']["reminder_kind"],"name"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "reminders_athlete_id_fkey"
      columns: ["athlete_id"]
isOneToOne: false
      referencedRelation: "athlete_profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"workout_exercises": {
                  Row: {
                    "breathing": string,"exercise_id": string | null,"id": string,"mistakes": (string)[],"name": string,"position": number,"technique": (string)[],"unit": Database["public"]['Enums']["exercise_unit"],"video_url": string,"workout_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "breathing"?: string,"exercise_id"?: string | null,"id"?: string,"mistakes"?: (string)[],"name": string,"position": number,"technique"?: (string)[],"unit": Database["public"]['Enums']["exercise_unit"],"video_url"?: string,"workout_id": string
                  }
                  Update: {
                    "breathing"?: string,"exercise_id"?: string | null,"id"?: string,"mistakes"?: (string)[],"name"?: string,"position"?: number,"technique"?: (string)[],"unit"?: Database["public"]['Enums']["exercise_unit"],"video_url"?: string,"workout_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "workout_exercises_exercise_id_fkey"
      columns: ["exercise_id"]
isOneToOne: false
      referencedRelation: "exercises"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "workout_exercises_workout_id_fkey"
      columns: ["workout_id"]
isOneToOne: false
      referencedRelation: "workouts"
      referencedColumns: ["id"]
    }
                  ]
                },"workout_sets": {
                  Row: {
                    "done_at": string | null,"id": string,"position": number,"reps": number | null,"target_reps": number,"target_weight": number,"weight": number | null,"workout_exercise_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "done_at"?: string | null,"id"?: string,"position": number,"reps"?: number | null,"target_reps": number,"target_weight"?: number,"weight"?: number | null,"workout_exercise_id": string
                  }
                  Update: {
                    "done_at"?: string | null,"id"?: string,"position"?: number,"reps"?: number | null,"target_reps"?: number,"target_weight"?: number,"weight"?: number | null,"workout_exercise_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "workout_sets_workout_exercise_id_fkey"
      columns: ["workout_exercise_id"]
isOneToOne: false
      referencedRelation: "workout_exercises"
      referencedColumns: ["id"]
    }
                  ]
                },"workouts": {
                  Row: {
                    "arrival_time": string | null,"athlete_id": string,"coach_id": string,"coach_note": string,"created_at": string,"day": string,"finished_at": string | null,"id": string,"move_note": string,"program_id": string | null,"started_at": string | null,"status": Database["public"]['Enums']["workout_status"],"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "arrival_time"?: string | null,"athlete_id": string,"coach_id": string,"coach_note"?: string,"created_at"?: string,"day": string,"finished_at"?: string | null,"id"?: string,"move_note"?: string,"program_id"?: string | null,"started_at"?: string | null,"status"?: Database["public"]['Enums']["workout_status"],"title": string
                  }
                  Update: {
                    "arrival_time"?: string | null,"athlete_id"?: string,"coach_id"?: string,"coach_note"?: string,"created_at"?: string,"day"?: string,"finished_at"?: string | null,"id"?: string,"move_note"?: string,"program_id"?: string | null,"started_at"?: string | null,"status"?: Database["public"]['Enums']["workout_status"],"title"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "workouts_athlete_id_fkey"
      columns: ["athlete_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "workouts_coach_id_fkey"
      columns: ["coach_id"]
isOneToOne: false
      referencedRelation: "coach_profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "workouts_program_id_fkey"
      columns: ["program_id"]
isOneToOne: false
      referencedRelation: "programs"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "assign_workouts":
{ Args: { "athlete": string,"days": (string)[],"note"?: string,"program": string }; Returns: number
                           },
"athlete_stats":
{ Args: { "athlete": string,"today": string }; Returns: {
              "best_steps": number,"best_streak": number,"best_volume": number,"best_water": number,"done": number,"missed": number,"protein_days": number,"streak": number
            }[]
                           },
"cancel_request":
{ Args: { "request_id": string }; Returns: undefined
                           },
"confirm_workout":
{ Args: { "arrival": string,"workout": string }; Returns: undefined
                           },
"decide_request":
{ Args: { "accept": boolean,"request_id": string }; Returns: undefined
                           },
"delete_workout":
{ Args: { "workout": string }; Returns: undefined
                           },
"edit_workout":
{ Args: { "items": Json,"new_title": string,"note": string,"workout": string }; Returns: undefined
                           },
"end_coaching":
{ Args: { "athlete": string,"reason": string }; Returns: undefined
                           },
"finish_workout":
{ Args: { "workout": string }; Returns: undefined
                           },
"log_set":
{ Args: { "actual_reps": number,"actual_weight": number,"done": boolean,"set_id": string }; Returns: undefined
                           },
"move_workout":
{ Args: { "new_day": string,"workout": string }; Returns: undefined
                           },
"payment_status":
{ Args: Record<PropertyKey, never>; Returns: {
              "athlete_id": string,"coach_id": string,"period_from": string,"period_until": string,"plan": Database["public"]['Enums']["payment_plan"],"price": number,"sessions_left": number,"sessions_total": number
            }[]
                           },
"personal_records":
{ Args: { "athlete": string }; Returns: {
              "best": number,"exercise_id": string,"history": (number)[],"name": string
            }[]
                           },
"previous_bests":
{ Args: { "workout": string }; Returns: {
              "best": number,"exercise_id": string
            }[]
                           },
"record_payment":
{ Args: { "athlete": string,"pay_method": Database["public"]['Enums']["payment_method"],"quantity": number,"start_day": string }; Returns: undefined
                           },
"request_move":
{ Args: { "reason": string,"workout": string }; Returns: undefined
                           },
"resume_coaching":
{ Args: { "athlete": string }; Returns: undefined
                           },
"review_user":
{ Args: { "new_role": Database["public"]['Enums']["app_role"],"user_id": string }; Returns: undefined
                           },
"save_program":
{ Args: { "items": Json,"program_id": string,"program_name": string }; Returns: string
                           },
"set_user_access":
{ Args: { "enabled": boolean,"user_id": string }; Returns: undefined
                           },
"set_user_role":
{ Args: { "new_role": Database["public"]['Enums']["app_role"],"user_id": string }; Returns: undefined
                           },
"start_training":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"start_workout":
{ Args: { "workout": string }; Returns: undefined
                           },
"telegram_save":
{ Args: { "new_user"?: string,"tg_id": number,"tg_phone": string,"tg_username": string }; Returns: string
                           },
"telegram_user":
{ Args: { "tg_id": number }; Returns: string
                           }
          }
          Enums: {
            "access_status": "pending"|"active"|"rejected"|"disabled","app_role": "athlete"|"coach"|"admin","athlete_goal": "gain"|"lose"|"strength"|"relief"|"health","exercise_unit": "reps"|"seconds","goal_metric": "body_weight"|"exercise_weight"|"daily_steps","meal_kind": "breakfast"|"lunch"|"snack"|"dinner","muscle_group": "chest"|"back"|"legs"|"shoulders"|"arms"|"core"|"cardio","payment_method": "cash"|"card"|"transfer","payment_plan": "monthly"|"sessions","reminder_kind": "meal"|"supplement","request_kind": "join"|"trial","request_status": "sent"|"accepted"|"declined"|"cancelled","workout_status": "pending"|"confirmed"|"move_requested"|"in_progress"|"done"|"missed"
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
            "access_status": ["pending", "active", "rejected", "disabled"],"app_role": ["athlete", "coach", "admin"],"athlete_goal": ["gain", "lose", "strength", "relief", "health"],"exercise_unit": ["reps", "seconds"],"goal_metric": ["body_weight", "exercise_weight", "daily_steps"],"meal_kind": ["breakfast", "lunch", "snack", "dinner"],"muscle_group": ["chest", "back", "legs", "shoulders", "arms", "core", "cardio"],"payment_method": ["cash", "card", "transfer"],"payment_plan": ["monthly", "sessions"],"reminder_kind": ["meal", "supplement"],"request_kind": ["join", "trial"],"request_status": ["sent", "accepted", "declined", "cancelled"],"workout_status": ["pending", "confirmed", "move_requested", "in_progress", "done", "missed"]
          }
        }
} as const
