import { RoleRoute } from './RoleRoute'

export function EventManagerRoute() {
  return (
    <RoleRoute
      allowedRoles={['ADMIN', 'ORGANIZER']}
      deniedTitle="Organizer or admin access required"
      deniedMessage="You need an organizer or administrator account to manage events."
    />
  )
}
