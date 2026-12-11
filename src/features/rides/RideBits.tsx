import type { Ride } from '@/api/types';
import { Badge, StatusBadge } from '@/components/Badge';
import { Icon } from '@/design/Icon';
import { place } from '@/lib/format';

export function RouteMini({ ride }: { ride: Pick<Ride, 'pickup' | 'dropoff'> }) {
  return (
    <div className="route-mini">
      <span>
        <i />
        {place(ride.pickup)}
      </span>
      <span>
        <i className="d" />
        {place(ride.dropoff)}
      </span>
    </div>
  );
}

// Backend status names are canonical; the prototype's labels are applied in StatusBadge.
export function RideStatusBadge({ ride }: { ride: Pick<Ride, 'status' | 'cancelledBy'> }) {
  return <StatusBadge status={ride.status} />;
}

export function TypeBadge() {
  return (
    <Badge>
      <Icon name="bike" /> E-Bike
    </Badge>
  );
}
