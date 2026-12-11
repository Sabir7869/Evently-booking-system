import { RoleRoute } from './RoleRoute'

export function AdminRoute() {
  return (
    <RoleRoute
      allowedRoles={['ADMIN']}
      deniedTitle="Admin access required"
      deniedMessage="You do not have permission to view administrative pages."
    />
  )
}
