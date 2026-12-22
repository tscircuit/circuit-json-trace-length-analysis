import { expect, test } from "bun:test"

import { analyzeCircuitJsonTraceLength } from "lib/index"
import circuitJson from "./assets/net-owned-route.json"

test("one PCB route owned by a two-pin net", () => {
  // R1.pin1 (0, 0) → (0, 4) → R2.pin1 (3, 4) is 7 mm of copper, 5 mm apart.
  const analysis = analyzeCircuitJsonTraceLength(circuitJson, {
    targetPinOrNet: "net.SENSE",
  })

  expect(analysis.toString()).toMatchInlineSnapshot(`
    "<TraceLengthAnalysis requestedTarget="net.SENSE" resolvedTarget="net.SENSE" targetKind="net" traceCount="2" totalLengthMm="5.00" totalStraightLineDistanceMm="5.00">
      <Trace id="source_trace_0:source_port_0" label="R1.pin1 -&gt; net.SENSE" connectionType="via net" lengthMm="2.50" straightLineDistanceMm="2.50">
        <ConnectedPins>
          <Pin ref="R1.pin1" />
          <Pin ref="R2.pin1" />
        </ConnectedPins>
        <PinPositions>
          <Pin ref="R1.pin1" x="0.00" y="0.00" layers="top" />
          <Pin ref="R2.pin1" x="3.00" y="4.00" layers="top" />
        </PinPositions>
        <Connection kind="via net" target="net.SENSE" x="1.50" y="2.00" layer="top" />
        <TraceRequirements none />
      </Trace>
      <Trace id="source_trace_1:source_port_2" label="R2.pin1 -&gt; net.SENSE" connectionType="via net" lengthMm="2.50" straightLineDistanceMm="2.50">
        <ConnectedPins>
          <Pin ref="R2.pin1" />
          <Pin ref="R1.pin1" />
        </ConnectedPins>
        <PinPositions>
          <Pin ref="R2.pin1" x="3.00" y="4.00" layers="top" />
          <Pin ref="R1.pin1" x="0.00" y="0.00" layers="top" />
        </PinPositions>
        <Connection kind="via net" target="net.SENSE" x="1.50" y="2.00" layer="top" />
        <TraceRequirements none />
      </Trace>
    </TraceLengthAnalysis>"
  `)
})
