import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type ReactNode } from 'react'
import {
  fulfillmentApi as api,
  type DispatchOrder,
  type Driver,
  type Outcome,
  type ProductionAction,
  type ProductionOrder,
} from './api/fulfillment-client'
import { dateLabel, orderCode } from './format'
import { isManagement, useSession } from './session'
import { ErrorBox, Loading, PageControls, StatusBadge, StatusPill } from './ui'
import styles from './app.module.css'
import board from './fulfillment.module.css'

const refresh = 4000
const privateKey = ['private', 'fulfillment'] as const
const today = () =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Warsaw' }).format(new Date())

function useWorkday() {
  const user = useSession(refresh).data
  const [date, setDate] = useState(today)
  const [page, setPage] = useState(1)
  return {
    user,
    date,
    page,
    setPage,
    selectDate(next: string) {
      setDate(next)
      setPage(1)
    },
    query: {
      queryKey: [...privateKey, user?.id, user?.role, date],
      enabled: Boolean(user && date),
      refetchInterval: refresh,
    },
  }
}

function Board({
  title,
  day,
  children,
}: {
  title: string
  day: ReturnType<typeof useWorkday>
  children: ReactNode
}) {
  return (
    <section className={board.board}>
      <header className={board.header}>
        <h1>{title}</h1>
        <label className={board.date}>
          Termin dostawy
          <input type="date" value={day.date} onChange={(e) => day.selectDate(e.target.value)} />
        </label>
      </header>
      {day.date ? children : <p>Wybierz dzień dostawy.</p>}
    </section>
  )
}

function Totals({ title, values }: { title: string; values: [string, number][] }) {
  return (
    <section className={board.card}>
      <h2>{title}</h2>
      {values.length ? (
        <dl className={board.totals}>
          {values.map(([label, count], index) => (
            <div key={index}>
              <dt>{label}</dt>
              <dd>{count}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p>Brak porcji na ten dzień.</p>
      )}
    </section>
  )
}

const kitchenActions: Partial<Record<ProductionOrder['status'], [ProductionAction, string]>> = {
  ready: ['start', 'Rozpocznij przygotowanie'],
  preparing: ['prepare', 'Oznacz jako przygotowane'],
  prepared: ['pack', 'Oznacz jako spakowane'],
}

function KitchenOrder({ order, editable }: { order: ProductionOrder; editable: boolean }) {
  const client = useQueryClient()
  const action = kitchenActions[order.status]
  const advance = useMutation({
    mutationFn: (step: ProductionAction) => api.advance(order.order_id, step),
    onSettled: () => client.invalidateQueries({ queryKey: privateKey }),
  })
  const accepted = advance.isSuccess && advance.variables === 'start' && order.status === 'ready'
  return (
    <article className={board.card} aria-label={orderCode(order.order_id)}>
      <header className={board.cardTitle}>
        <h3>{orderCode(order.order_id)}</h3>
        {order.status === 'ready' ? (
          <StatusPill tone="pending">Do przygotowania</StatusPill>
        ) : (
          <StatusBadge status={order.status} />
        )}
      </header>
      <ul className={board.items}>
        {order.items.map((item) => (
          <li key={item.meal_id}>
            {item.meal_name} × {item.quantity}
          </li>
        ))}
      </ul>
      {editable && action && (
        <button
          className={styles.primaryButton}
          disabled={advance.isPending || accepted}
          onClick={() => advance.mutate(action[0])}
        >
          {accepted ? 'Oczekiwanie na potwierdzenie' : action[1]}
        </button>
      )}
      {advance.isError && <ErrorBox error={advance.error} />}
    </article>
  )
}

export function KitchenPage() {
  const day = useWorkday()
  const summary = useQuery({
    ...day.query,
    queryKey: [...day.query.queryKey, 'portions'],
    queryFn: () => api.portions(day.date),
  })
  const list = useQuery({
    ...day.query,
    queryKey: [...day.query.queryKey, 'production', day.page],
    queryFn: () => api.production(day.date, day.page),
  })
  return (
    <Board title="Produkcja w kuchni" day={day}>
      {summary.isError ? (
        <ErrorBox error={summary.error} onRetry={() => void summary.refetch()} />
      ) : (
        summary.data && (
          <Totals
            title="Porcje według dań"
            values={summary.data.map((item) => [item.meal_name, item.quantity])}
          />
        )
      )}
      <h2>Zamówienia do produkcji</h2>
      {list.isError ? (
        <ErrorBox error={list.error} onRetry={() => void list.refetch()} />
      ) : list.isPending ? (
        <Loading />
      ) : (
        <>
          {!list.data.count && <p>Brak zamówień na wybrany dzień.</p>}
          <div className={board.grid}>
            {list.data.results.map((order) => (
              <KitchenOrder
                key={order.order_id}
                order={order}
                editable={day.user?.role === 'kitchen' || isManagement(day.user)}
              />
            ))}
          </div>
          {(list.data.next || list.data.previous) && (
            <PageControls
              page={day.page}
              data={list.data}
              label="zamówień"
              onChange={day.setPage}
            />
          )}
        </>
      )}
    </Board>
  )
}

function Assignment({ order, drivers }: { order: DispatchOrder; drivers: Driver[] }) {
  const previous = order.delivery?.driver_id ?? null
  const [selected, setSelected] = useState(previous ?? '')
  const client = useQueryClient()
  const assign = useMutation({
    mutationFn: () => api.assign(order.order_id, selected, previous),
    onSettled: () => client.invalidateQueries({ queryKey: privateKey }),
  })
  return (
    <>
      <form
        className={board.controls}
        onSubmit={(e) => {
          e.preventDefault()
          assign.mutate()
        }}
      >
        <label className={board.choice}>
          Kierowca
          <select value={selected} required onChange={(e) => setSelected(e.target.value)}>
            <option value="">Wybierz kierowcę</option>
            {previous && !drivers.some((d) => d.id === previous) && (
              <option value={previous} disabled>
                Nieaktywny kierowca
              </option>
            )}
            {drivers.map((driver) => (
              <option key={driver.id} value={driver.id}>
                {driver.name}
              </option>
            ))}
          </select>
        </label>
        <button
          className={styles.primaryButton}
          disabled={!selected || selected === previous || assign.isPending}
        >
          {previous ? 'Zmień kierowcę' : 'Przydziel'}
        </button>
      </form>
      {!drivers.length && <p>Brak aktywnych kierowców.</p>}
      {assign.isError && <ErrorBox error={assign.error} />}
    </>
  )
}

function DriverActions({ order, driverId }: { order: DispatchOrder; driverId: string }) {
  const [open, setOpen] = useState(false)
  const client = useQueryClient()
  const contact = useQuery({
    queryKey: [...privateKey, driverId, 'contact', order.order_id],
    queryFn: () => api.contact(order.order_id),
    enabled: open,
    gcTime: 0,
    refetchInterval: refresh,
  })
  const complete = useMutation({
    mutationFn: (outcome: Outcome) => api.complete(order.order_id, outcome),
    onSuccess: () => setOpen(false),
    onSettled: () => client.invalidateQueries({ queryKey: privateKey }),
  })
  return (
    <>
      <button
        className={styles.secondaryButton}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        {open ? 'Ukryj dane dostawy' : 'Pokaż adres i telefon'}
      </button>
      {open &&
        (contact.isError ? (
          <ErrorBox error={contact.error} onRetry={() => void contact.refetch()} />
        ) : contact.isPending ? (
          <Loading />
        ) : (
          <div className={board.contact}>
            <strong>{contact.data.delivery_address}</strong>
            <a href={'tel:' + contact.data.contact_phone}>{contact.data.contact_phone}</a>
          </div>
        ))}
      <div className={board.controls}>
        <button
          className={styles.primaryButton}
          disabled={complete.isPending}
          onClick={() => complete.mutate('delivered')}
        >
          Potwierdź doręczenie
        </button>
        <button
          className={styles.secondaryButton}
          disabled={complete.isPending}
          onClick={() => {
            if (window.confirm('Zapisać nieudaną dostawę?')) complete.mutate('failed')
          }}
        >
          Zgłoś nieudaną dostawę
        </button>
      </div>
      {complete.isError && <ErrorBox error={complete.error} />}
    </>
  )
}

export function DeliveriesPage() {
  const day = useWorkday()
  const manager = isManagement(day.user)
  const list = useQuery({
    ...day.query,
    queryKey: [...day.query.queryKey, 'deliveries', day.page],
    queryFn: () => api.deliveries(day.date, day.page),
  })
  const summary = useQuery({
    ...day.query,
    queryKey: [...day.query.queryKey, 'summary'],
    queryFn: () => api.summary(day.date),
    enabled: manager && !!day.date,
  })
  const drivers = useQuery({
    queryKey: [...privateKey, day.user?.id, 'drivers'],
    queryFn: api.drivers,
    enabled: manager,
    refetchInterval: refresh,
  })
  const counts = summary.data
  return (
    <Board title={manager ? 'Przydział dostaw' : 'Moje dostawy'} day={day}>
      {manager &&
        (summary.isError ? (
          <ErrorBox error={summary.error} onRetry={() => void summary.refetch()} />
        ) : (
          counts && (
            <Totals
              title="Wyniki dnia"
              values={[
                ['Do przydziału', counts.unassigned],
                ['U kierowcy', counts.assigned],
                ['Doręczone', counts.delivered],
                ['Nieudane', counts.failed],
                ['Przed terminem', counts.early],
                ['W terminie', counts.on_time],
                ['Po terminie', counts.late],
              ]}
            />
          )
        ))}
      {manager && drivers.isError && (
        <ErrorBox error={drivers.error} onRetry={() => void drivers.refetch()} />
      )}
      {list.isError ? (
        <ErrorBox error={list.error} onRetry={() => void list.refetch()} />
      ) : list.isPending ? (
        <Loading />
      ) : (
        <>
          {!list.data.count && (
            <p>
              {manager
                ? 'Brak spakowanych zamówień na wybrany dzień.'
                : 'Brak przydzielonych dostaw na wybrany dzień.'}
            </p>
          )}
          <div className={board.grid}>
            {list.data.results.map((order) => {
              const delivery = order.delivery
              return (
                <article
                  key={order.order_id}
                  className={board.card}
                  aria-label={orderCode(order.order_id)}
                >
                  <header className={board.cardTitle}>
                    <h3>{orderCode(order.order_id)}</h3>
                    {delivery ? (
                      <StatusBadge status={delivery.outcome || 'assigned'} />
                    ) : (
                      <StatusPill tone="pending">Do przydziału</StatusPill>
                    )}
                  </header>
                  {delivery?.completed_at && <p>Zakończono {dateLabel(delivery.completed_at)}</p>}
                  {manager && delivery?.completed_at && (
                    <p>
                      Kierowca:{' '}
                      {drivers.data?.find((d) => d.id === delivery.driver_id)?.name ??
                        delivery.driver_id}
                    </p>
                  )}
                  {manager && !delivery?.completed_at && drivers.isSuccess && (
                    <Assignment
                      key={delivery?.driver_id ?? 'new'}
                      order={order}
                      drivers={drivers.data}
                    />
                  )}
                  {!manager &&
                    day.user?.role === 'driver' &&
                    delivery &&
                    !delivery.completed_at && (
                      <DriverActions order={order} driverId={day.user.id} />
                    )}
                </article>
              )
            })}
          </div>
          {(list.data.next || list.data.previous) && (
            <PageControls page={day.page} data={list.data} label="dostaw" onChange={day.setPage} />
          )}
        </>
      )}
    </Board>
  )
}
