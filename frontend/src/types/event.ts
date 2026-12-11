export interface BackendEvent {
  id: number
  event_code: string
  name: string
  venue: string
  category: string
  event_datetime: string
  ticket_price: string
  available_seats: number
  created_at: string
}

export interface CreateEventPayload {
  event_code: string
  name: string
  venue: string
  category: string
  event_datetime: string
  ticket_price: string
  available_seats: number
}

export interface UpdateEventPayload {
  event_code: string
  name: string
  venue: string
  category: string
  event_datetime: string
  ticket_price: string
}

export interface AddEventSeatsPayload {
  seats_to_add: number
}

export interface FetchEventsParams {
  skip?: number
  limit?: number
  search?: string
  category?: string
  venue?: string
  date?: string
  start_date?: string
  end_date?: string
  min_price?: string
  max_price?: string
}
