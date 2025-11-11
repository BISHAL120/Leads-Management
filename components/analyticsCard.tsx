import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'

interface MiniChartCardProps {
  title: string
  value: number
  change?: string
  bars: number[]
  barMax?: number
}

const MiniChartCard = ({
  title,
  value,
  change = '+12% vs last hour',
  bars,
  barMax = 1000,
}: MiniChartCardProps) => {
  const now = new Date()
  const labels: string[] = []
  for (let i = 4; i >= 0; i--) {
    const d = new Date(now.getTime() - i * 60 * 60 * 1000)
    const hour = d.getHours()
    const ampm = hour >= 12 ? 'PM' : 'AM'
    const displayHour = hour % 12 === 0 ? 12 : hour % 12
    labels.push(`${displayHour}${ampm}`)
  }

  return (
    <Card className="relative overflow-hidden gap-1">
      <CardHeader className="flex flex-row items-start justify-between">
        <div>
          <div className="flex flex-col items-start gap-2">
            <CardTitle className="text-2xl items-start font-semibold text-foreground">
              {title}
            </CardTitle>
          </div>
        </div>
        <div className="shrink-0 flex flex-col">
          <span className="text-3xl font-bold">{value}</span>
          <span className="text-xs text-green-600 font-medium mt-1">
            {change}
          </span>
        </div>
      </CardHeader>
      <CardContent className="flex items-center gap-4 h-28">
        <div className="flex-1 flex flex-col justify-end h-full overflow-hidden">
          <div className="flex items-end gap-1 h-full">
            {bars.map((h, i) => {
              const pct = barMax > 0 ? Math.min(100, (h / barMax) * 100) : 0
              return (
                <div
                  key={i}
                  className="flex-1 bg-linear-to-t from-blue-600 to-blue-400 rounded-t group relative"
                  style={{ height: `${pct}%` }}
                  title={`Bar ${i + 1}`}
                >
                  <div className="absolute bottom-0 mb-2 left-1/2 -translate-x-1/2 px-2 py-1 text-xs text-white bg-gray-800 rounded opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
                    {h}
                  </div>
                </div>
              )
            })}
          </div>
          <div className="flex items-end gap-1 mt-1">
            {labels.map((label, idx) => (
              <div
                key={idx}
                className="flex-1 text-center text-xs text-muted-foreground"
              >
                {label}
              </div>
            ))}
          </div>
        </div>
      </CardContent>
    </Card>
  )
}

export default MiniChartCard

export const AnalyticsCard = () => {
  const totals = { total: 1234 } // dummy data

  return (
    <div className="grid gap-4 md:grid-cols-3">
      <MiniChartCard
        title="Total Leads"
        value={totals.total}
        bars={[800, 300, 200, 500, 100]}
      />
      <MiniChartCard
        title="Unassigned"
        value={totals.total}
        bars={[700, 350, 450, 550, 200]}
      />
      <MiniChartCard
        title="Assigned"
        value={totals.total}
        bars={[40, 65, 45, 80, 60]}
        barMax={100}
      />
    </div>
  )
}