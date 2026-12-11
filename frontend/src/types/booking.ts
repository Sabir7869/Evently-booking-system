export type BookingStatus = 'CONFIRMED' | 'CANCELLED' | (string & {})

export interface Booking {
  id: number
  user_id: number
  event_id: number
  tickets: number
  total_price: string
  booked_at: string
  status: BookingStatus
}

export interface CreateBookingPayload {
  tickets: number
}

export interface EventAttendee {
  booking_id: number
  user_name: string
  tickets: number
  booked_at: string
  status: BookingStatus
}
