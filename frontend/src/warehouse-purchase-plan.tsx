import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useOutletContext } from 'react-router'
import { api, menuKey, type User } from './api/client'
import { inventoryApi, inventoryKeys, inventoryRefreshInterval } from './api/inventory-client'
import { dateLabel, stockQuantity, today } from './format'
import { ErrorBox, Loading } from './ui'
import styles from './app.module.css'
import warehouse from './warehouse.module.css'

function tomorrow() {
  const day = new Date(today() + 'T00:00:00Z')
  day.setUTCDate(day.getUTCDate() + 1)
  return day.toISOString().slice(0, 10)
}

export function WarehousePurchasePlan() {
  const user = useOutletContext<User>()
  const [through, setThrough] = useState(tomorrow)
  const plan = useQuery({
    queryKey: inventoryKeys.purchasePlan(user.id, through),
    queryFn: () => inventoryApi.purchasePlan(through),
    enabled: Boolean(through),
    refetchInterval: inventoryRefreshInterval,
  })
  const data = through && plan.isSuccess ? plan.data : undefined
  const menu = useQuery({
    queryKey: menuKey,
    queryFn: api.menu,
    enabled: Boolean(data?.missing_recipes.length),
  })
  const names = new Map(menu.data?.map((meal) => [meal.id, meal.name]))
  return (
    <section className={styles.orderPanel} aria-labelledby="purchase-heading">
      <div className={warehouse.panelHeader}>
        <div>
          <h2 id="purchase-heading">Lista zakupów</h2>
          <p>Uwzględniamy zaległe zamówienia i zapas minimalny. Odliczamy wolny stan magazynu.</p>
        </div>
        <label className={warehouse.dateFilter}>
          Dostawy do dnia włącznie
          <input
            type="date"
            required
            value={through}
            onChange={(event) => setThrough(event.target.value)}
          />
        </label>
      </div>
      {!through ? (
        <p className={styles.empty}>Wybierz ostatni dzień dostawy.</p>
      ) : plan.isPending ? (
        <Loading>Obliczanie zakupów…</Loading>
      ) : plan.isError ? (
        <ErrorBox error={plan.error} onRetry={() => void plan.refetch()} />
      ) : null}
      {data && data.missing_recipes.length > 0 && (
        <div role="status" className={warehouse.missingRecipes}>
          <strong>Lista jest niepełna.</strong> Pominięto dania bez receptur.
          <ul className={warehouse.shortages}>
            {data.missing_recipes.map((id) => (
              <li key={id}>{names.get(id) ?? id}</li>
            ))}
          </ul>
        </div>
      )}
      {data &&
        (data.lines.length > 0 ? (
          <table className={styles.orderTable} aria-label={'Zakupy do ' + dateLabel(data.through)}>
            <thead>
              <tr>
                <th scope="col">Składnik</th>
                <th scope="col">Na zamówienia</th>
                <th scope="col">Wolny zapas</th>
                <th scope="col">Minimum</th>
                <th scope="col">Do kupienia</th>
              </tr>
            </thead>
            <tbody>
              {data.lines.map((line) => (
                <tr key={line.ingredient_id}>
                  <td data-label="Składnik">
                    <strong>{line.name}</strong>
                  </td>
                  <td data-label="Na zamówienia">{stockQuantity(line.needed, line.unit)}</td>
                  <td data-label="Wolny zapas">{stockQuantity(line.available, line.unit)}</td>
                  <td data-label="Minimum">{stockQuantity(line.minimum, line.unit)}</td>
                  <td data-label="Do kupienia">
                    <strong className={warehouse.toBuy}>
                      {stockQuantity(line.to_buy, line.unit)}
                    </strong>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          !data.missing_recipes.length && (
            <p className={styles.empty}>
              Zapas wystarczy na dostawy do {dateLabel(data.through)} włącznie. Minimum jest
              zachowane.
            </p>
          )
        ))}
    </section>
  )
}
