import { expect, test } from "bun:test"

import { analyzeCircuitJsonTraceLength } from "lib/index"
import circuitJson from "./assets/net-owned-route.json"

test("one PCB route owned by a two-pin net", () => {
  // R1.pin1 (0, 0) → (0, 4) → R2.pin1 (3, 4) is 7 mm of copper, 5 mm apart.
  const analysis = analyzeCircuitJsonTraceLength(circuitJson, {
    targetPinOrNet: "net.SENSE",
  })

  expect(analysis.totalLengthMm).toBe(7)
  expect(analysis.totalStraightLineDistanceMm).toBe(5)
  expect(analysis.toString()).toMatchInlineSnapshot(`
    "<TraceLengthAnalysis requestedTarget="net.SENSE" resolvedTarget="net.SENSE" targetKind="net" traceCount="1" totalLengthMm="7.00" totalStraightLineDistanceMm="5.00">
      <Trace id="source_trace_0:source_port_0" label="R1.pin1 -&gt; R2.pin1" connectionType="via net" lengthMm="7.00" straightLineDistanceMm="5.00">
        <ConnectedPins>
          <Pin ref="R1.pin1" />
          <Pin ref="R2.pin1" />
        </ConnectedPins>
        <PinPositions>
          <Pin ref="R1.pin1" x="0.00" y="0.00" layers="top" />
          <Pin ref="R2.pin1" x="3.00" y="4.00" layers="top" />
        </PinPositions>
        <Connection kind="via net" target="net.SENSE" />
        <TraceRequirements none />
        <Path>
          <Point x="0.00" y="0.00" layer="top" kind="endpoint" />
          <Point x="0.00" y="4.00" layer="top" kind="track" />
          <Point x="3.00" y="4.00" layer="top" kind="endpoint" />
        </Path>
      </Trace>
    </TraceLengthAnalysis>"
  `)
})

const unrouted = circuitJson.filter((item) => item.type !== "pcb_trace")
const pcbTrace = circuitJson.find((item) => item.type === "pcb_trace")!

function analyze(
  items: Parameters<typeof analyzeCircuitJsonTraceLength>[0],
  targetPinOrNet = "net.SENSE",
) {
  return analyzeCircuitJsonTraceLength(items, { targetPinOrNet })
}

test("either pin sees the full route and keeps its own source trace", () => {
  const items = circuitJson.toReversed().map((item) => {
    if (item.source_trace_id === "source_trace_0") {
      return { ...item, display_name: "Drive", max_length: 10 }
    }
    if (item.source_trace_id === "source_trace_1") {
      return { ...item, display_name: "Sense", max_length: 6 }
    }
    return item
  })

  for (const [pin, id, name, limit] of [
    ["R1.pin1", "source_trace_0", "Drive", 10],
    ["R2.pin1", "source_trace_1", "Sense", 6],
  ] as const) {
    const result = analyze(items, pin)
    expect(result.traceCount).toBe(1)
    const trace = result.listTraces()[0]!
    expect(trace.connectedPins[0]?.ref).toBe(pin)
    const [startPin, endPin] = trace.connectedPins
    expect(trace.points[0]).toMatchObject({ x: startPin?.x, y: startPin?.y })
    expect(trace.points.at(-1)).toMatchObject({ x: endPin?.x, y: endPin?.y })
    expect(trace.sourceTraceId).toBe(id)
    expect(trace.displayName).toBe(name)
    expect(trace.requirements.maxLengthMm).toBe(limit)
    expect(trace.lengthMm).toBe(7)
    expect(trace.straightLineDistanceMm).toBe(5)
  }

  const net = analyze(items)
  expect(net.totalLengthMm).toBe(7)
  expect(net.listTraces()[0]?.sourceTraceId).toBe("source_trace_0")
  expect(net.listTraces()[0]?.requirements.maxLengthMm).toBe(6)
})

test("unrouted pins still use the net hub", () => {
  const net = analyze(unrouted)
  expect(net.traceCount).toBe(2)
  expect(net.totalLengthMm).toBe(5)
  expect(analyze(unrouted, "R2.pin1").totalLengthMm).toBe(2.5)
})

test("endpoint matches alone cannot establish ownership", () => {
  const other = { type: "source_net", source_net_id: "other", name: "OTHER" }
  for (const source_trace_id of ["other", "unknown", undefined]) {
    const items = [
      ...unrouted,
      other,
      { ...pcbTrace, source_trace_id, connection_name: "source_net_0" },
    ]
    expect(analyze(items).totalLengthMm).toBe(5)
    expect(analyze(items, "R1.pin1").totalLengthMm).toBe(2.5)
  }
})

test.each([
  ["missing start", { start: undefined, end: "pcb_port_2" }],
  ["missing end", { start: "pcb_port_0", end: undefined }],
  ["same port at both ends", { start: "pcb_port_0", end: "pcb_port_0" }],
  ["unknown port", { start: "pcb_port_0", end: "unknown" }],
])("ignore a path with %s", (_, { start, end }) => {
  const [first, bend, last] = pcbTrace.route!
  const route = [
    { ...first, start_pcb_port_id: start },
    bend,
    { ...last, end_pcb_port_id: end },
  ]
  expect(analyze([...unrouted, { ...pcbTrace, route }]).totalLengthMm).toBe(5)
})

test("two routes or a reused PCB port ID make the match ambiguous", () => {
  const extra = { ...pcbTrace, pcb_trace_id: "another_route" }
  expect(analyze([...circuitJson, extra]).totalLengthMm).toBe(5)
  const duplicate = {
    ...circuitJson.find((item) => item.pcb_port_id === "pcb_port_2")!,
    source_port_id: "other",
  }
  expect(analyze([...circuitJson, duplicate]).totalLengthMm).toBe(5)
})

test("a path between two pins cannot account for a third terminal", () => {
  const branched = [
    ...circuitJson,
    {
      type: "source_port",
      source_port_id: "third",
      source_component_id: "source_component_1",
      name: "pin2",
    },
    {
      type: "pcb_port",
      pcb_port_id: "third_pad",
      source_port_id: "third",
      x: 3,
      y: 0,
      layers: ["top"],
    },
    {
      type: "source_trace",
      source_trace_id: "branch",
      connected_source_port_ids: ["third"],
      connected_source_net_ids: ["source_net_0"],
    },
  ]
  const result = analyze(branched)
  expect(result.traceCount).toBe(3)
  expect(result.listTraces().every((trace) => !trace.points.length)).toBe(true)
})

test("the net, source traces, ports and route must agree on the subcircuit", () => {
  const items = circuitJson.map((item) => ({ ...item, subcircuit_id: "a" }))
  expect(analyze(items).totalLengthMm).toBe(7)
  for (const type of [
    "source_net",
    "source_trace",
    "source_port",
    "pcb_port",
    "pcb_trace",
  ]) {
    const conflict = items.map((item) =>
      item.type === type ? { ...item, subcircuit_id: "b" } : item,
    )
    expect(analyze(conflict).totalLengthMm).toBe(5)
  }
})

test("a net route cannot replace an explicit source trace route with the same endpoints", () => {
  const direct = {
    ...pcbTrace,
    pcb_trace_id: "explicit",
    source_trace_id: "source_trace_1",
    route: pcbTrace.route!.filter((_, i) => i !== 1),
  }
  expect(analyze([...circuitJson, direct], "R2.pin1").totalLengthMm).toBe(5)
  for (const target of ["net.SENSE", "R1.pin1", "R2.pin1"]) {
    expect(analyze([...circuitJson, direct], target).toString()).toBe(
      analyze([...unrouted, direct], target).toString(),
    )
  }
})
