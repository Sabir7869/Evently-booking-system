import type {
  AddEventSeatsPayload,
  BackendEvent,
  CreateEventPayload,
  FetchEventsParams,
  UpdateEventPayload,
} from '../types/event'
import { apiClient } from './api'

export async function fetchEvents(
  params?: FetchEventsParams,
  signal?: AbortSignal,
): Promise<BackendEvent[]> {
  const { data } = await apiClient.get<BackendEvent[]>('/events', {
    params,
    signal,
  })
  return data
}

export async function fetchManagedEvents(
  params?: { skip?: number; limit?: number },
  signal?: AbortSignal,
): Promise<BackendEvent[]> {
  const { data } = await apiClient.get<BackendEvent[]>('/events/managed', {
    params,
    signal,
  })
  return data
}

export async function fetchEventById(
  eventId: number,
  signal?: AbortSignal,
): Promise<BackendEvent> {
  const { data } = await apiClient.get<BackendEvent>(`/events/${eventId}`, {
    signal,
  })
  return data
}

export async function createEvent(
  payload: CreateEventPayload,
): Promise<BackendEvent> {
  const { data } = await apiClient.post<BackendEvent>('/events', payload)
  return data
}

export async function updateEvent(
  eventId: number,
  payload: UpdateEventPayload,
): Promise<BackendEvent> {
  const { data } = await apiClient.put<BackendEvent>(
    `/events/${eventId}`,
    payload,
  )
  return data
}

export async function deleteEvent(eventId: number): Promise<void> {
  await apiClient.delete(`/events/${eventId}`)
}

export async function addEventSeats(
  eventId: number,
  payload: AddEventSeatsPayload,
): Promise<BackendEvent> {
  const { data } = await apiClient.patch<BackendEvent>(
    `/events/${eventId}/seats`,
    payload,
  )
  return data
}
