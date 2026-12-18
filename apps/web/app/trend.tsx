import { LineChart, Line, YAxis, Tooltip } from "recharts";
export default function Trend({
  rows,
}: {
  rows: { score: number; at: number }[];
}) {
  return rows.length < 2 ? (
    <small>Trend needs two observations</small>
  ) : (
    <LineChart width={280} height={70} data={rows}>
      <YAxis hide domain={[0, 100]} />
      <Tooltip />
      <Line dataKey="score" stroke="#30cea0" />
    </LineChart>
  );
}
