import type {
  Booking,
  CreateBookingPayload,
  EventAttendee,
} from '../types/booking'
import { apiClient } from './api'

export async function bookEventTickets(
  eventId: number,
  payload: CreateBookingPayload,
): Promise<Booking> {
  const { data } = await apiClient.post<Booking>(
    `/events/${eventId}/book`,
    payload,
  )
  return data
}

export async function fetchMyBookings(signal?: AbortSignal): Promise<Booking[]> {
  const { data } = await apiClient.get<Booking[]>('/bookings/my', { signal })
  return data
}

export async function cancelBooking(bookingId: number): Promise<Booking> {
  const { data } = await apiClient.post<Booking>(`/bookings/${bookingId}/cancel`)
  return data
}

export async function fetchEventAttendees(
  eventId: number,
  signal?: AbortSignal,
): Promise<EventAttendee[]> {
  const { data } = await apiClient.get<EventAttendee[]>(
    `/events/${eventId}/attendees`,
    { signal },
  )
  return data
}
