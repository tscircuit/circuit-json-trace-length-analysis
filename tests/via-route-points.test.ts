import { expect, test } from "bun:test"
import { analyzeCircuitJsonTraceLength } from "lib/index"

test("preserves via points and resolves their to_layer across top, inner, and bottom transitions", () => {
  const circuitJson = [
    {
      type: "source_component",
      source_component_id: "comp_1",
      name: "U1",
    },
    {
      type: "source_component",
      source_component_id: "comp_2",
      name: "R1",
    },
    {
      type: "source_port",
      source_port_id: "sp_1",
      source_component_id: "comp_1",
      name: "OUT",
    },
    {
      type: "source_port",
      source_port_id: "sp_2",
      source_component_id: "comp_2",
      name: "pin1",
    },
    {
      type: "pcb_port",
      pcb_port_id: "pp_1",
      source_port_id: "sp_1",
      x: 0,
      y: 0,
      layers: ["top"],
    },
    {
      type: "pcb_port",
      pcb_port_id: "pp_2",
      source_port_id: "sp_2",
      x: 15,
      y: 0,
      layers: ["top"],
    },
    {
      type: "source_trace",
      source_trace_id: "st_1",
      connected_source_port_ids: ["sp_1", "sp_2"],
    },
    {
      type: "pcb_trace",
      pcb_trace_id: "pt_1",
      source_trace_id: "st_1",
      route: [
        {
          route_type: "wire",
          x: 0,
          y: 0,
          layer: "top",
          start_pcb_port_id: "pp_1",
        },
        { route_type: "wire", x: 5, y: 0, layer: "top" },
        {
          route_type: "via",
          x: 5,
          y: 0,
          from_layer: "top",
          to_layer: "inner1",
        },
        { route_type: "wire", x: 5, y: 0, layer: "inner1" },
        { route_type: "wire", x: 10, y: 0, layer: "inner1" },
        {
          route_type: "via",
          x: 10,
          y: 0,
          from_layer: "inner1",
          to_layer: "bottom",
        },
        { route_type: "wire", x: 10, y: 0, layer: "bottom" },
        { route_type: "wire", x: 12, y: 0, layer: "bottom" },
        {
          route_type: "via",
          x: 12,
          y: 0,
          from_layer: "bottom",
          to_layer: "top",
        },
        { route_type: "wire", x: 12, y: 0, layer: "top" },
        {
          route_type: "wire",
          x: 15,
          y: 0,
          layer: "top",
          end_pcb_port_id: "pp_2",
        },
      ],
    },
  ]

  const analysis = analyzeCircuitJsonTraceLength(circuitJson, {
    targetPinOrNet: "U1.OUT",
  })

  const [trace] = analysis.listTraces()
  expect(trace).toBeDefined()
  expect(trace!.lengthMm).toBeCloseTo(15, 6)

  const vias = trace!.points.filter((p) => p.kind === "via")
  expect(vias).toEqual([
    { x: 5, y: 0, layer: "inner1", kind: "via" },
    { x: 10, y: 0, layer: "bottom", kind: "via" },
    { x: 12, y: 0, layer: "top", kind: "via" },
  ])
})
