import { useQuery } from '@tanstack/react-query';
import { stationsQuery } from '@/api/demo';
import { ridesSummaryQuery } from '@/api/rides';
import { PageHead } from '@/components/PageHead';
import { useT } from '@/i18n';

// The fare formula moved to App settings; service areas and stations wait for backend item B3.
export function PricingPage() {
  const t = useT();
  const stations = useQuery(stationsQuery());
  const summary = useQuery(ridesSummaryQuery());
  const areas = (summary.data?.areas ?? []).map((a) => a.label);

  return (
    <>
      <PageHead
        title={t('Fares & zones')}
        sub={t('How fares are worked out, where RydeE runs, and the battery swap stations.')}
      />
      <div className="grid g2" style={{ alignItems: 'start' }}>
        <div className="card">
          <div className="card-h">
            <h3>{t('Service areas')}</h3>
            <span className="sub">
              {areas.length} {t('live')}
            </span>
          </div>
          <div className="card-b">
            <div className="chips">
              {areas.map((a) => (
                <span key={a} className="badge green">
                  {a}
                </span>
              ))}
            </div>
            <div className="hr" />
            <h3 style={{ margin: '0 0 8px', fontSize: 14 }}>{t('Battery swap stations')}</h3>
            {(stations.data ?? []).map((st) => (
              <div className="hbar" key={st.name}>
                <span className="small">{st.name}</span>
                <span className="t">
                  <i
                    style={{
                      width: `${(st.ready / st.slots) * 100}%`,
                      background: st.ready < 4 ? 'var(--danger)' : 'var(--brand)',
                    }}
                  />
                </span>
                <b className="small num right">
                  {st.ready}/{st.slots}
                </b>
              </div>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}
