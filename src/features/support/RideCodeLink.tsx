import { useOpenRideByCode } from './useOpenRide';

export function RideCodeLink({ code }: { code: string }) {
  const open = useOpenRideByCode();
  return (
    <button type="button" className="link" onClick={() => void open(code)}>
      {code}
    </button>
  );
}
