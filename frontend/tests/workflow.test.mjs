import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import { computed, effectScope, nextTick, reactive, ref, watch } from "vue"

// Run the setup code with Vue's real reactivity, without a network session.
function load(file, dependencies, result) {
	let source = readFileSync(new URL("../src/" + file, import.meta.url), "utf8")
	if (file.endsWith(".vue"))
		source = source.split("<script setup>")[1].split("</script>")[0]
	source = source.replace(/^import .*$/gm, "").replace("export default ", "")
	const context = { ref, watch, computed, ...dependencies }
	return new Function(...Object.keys(context), source + "\nreturn " + result)(
		...Object.values(context)
	)
}

const document = {
	name: "L-1",
	doctype: "Leave Application",
	owner: "maker",
	state: "Waiting for Approval",
}
const translate = (text) =>
	({ Approve: "อนุมัติ", Dismiss: "ปิด" }[text] || text)

test("one native action per decision and the last role decides self approval", async () => {
	const userResource = { data: { name: "maker", roles: ["Maker"] } }
	const rows = [
		{ action: "Approve", allow_self_approval: 1 },
		{ action: "Approve", allow_self_approval: 0 },
		{ action: "Reject", allow_self_approval: 1 },
	]
	const useWorkflow = load(
		"composables/workflow.js",
		{
			userResource,
			__: translate,
			createResource: ({ transform }) => ({
				data: {
					workflow_state_field: "state",
					states: [{ state: "Draft", doc_status: 0, allow_edit: "Maker" }],
				},
				reload: async () => transform?.(rows),
			}),
		},
		"useWorkflow"
	)
	const workflow = useWorkflow(document.doctype)
	assert.equal(workflow.isReadOnly({ docstatus: 0 }), false)
	assert.deepEqual(await workflow.getTransitions(document), ["Reject"])
	userResource.data.name = "Administrator"
	assert.deepEqual(await workflow.getTransitions(document), [
		"Approve",
		"Reject",
	])
	userResource.data.name = "maker"
	rows.reverse()
	assert.deepEqual(await workflow.getTransitions(document), [
		"Reject",
		"Approve",
	])
})

test("a translated action submits the native value once, dismiss and old menu clicks do nothing", async (t) => {
	const submitted = []
	const props = reactive({
		doc: { ...document },
		view: "form",
		workflow: {
			getWorkflowStateField: () => "state",
			getTransitions: async () => ["Approve", "Reject"],
			applyWorkflow: async (doc, action) => submitted.push([doc.name, action]),
		},
	})
	const scope = effectScope()
	t.after(() => scope.stop())
	const ui = scope.run(() =>
		load(
			"components/WorkflowActionSheet.vue",
			{
				defineProps: () => props,
				defineEmits: () => () => {},
				inject: () => translate,
			},
			"({ actions, showActionSheet, sheetButtons, applyWorkflow })"
		)
	)
	await nextTick()
	const first = ui.actions.value[0]
	assert.equal(first.text, "อนุมัติ")
	for (let i = 0; i < 4; i++) {
		ui.showActionSheet.value = true
		assert.deepEqual(
			ui.sheetButtons.value.map((x) => x.text),
			["อนุมัติ", "Reject", "ปิด"]
		)
		await ui.applyWorkflow(ui.sheetButtons.value.at(-1).data)
	}
	props.doc = { ...document, name: "L-2" }
	await nextTick()
	await ui.applyWorkflow(first.data)
	assert.equal(submitted.length, 0)
	const current = ui.actions.value[0].data
	await Promise.all([ui.applyWorkflow(current), ui.applyWorkflow(current)])
	assert.deepEqual(submitted, [["L-2", "Approve"]])
})

test("a late response, reassignment or state change cannot leave stale names", async (t) => {
	const waiting = []
	const events = new Map()
	const socket = {
		emit() {},
		on: (key, fn) => events.set(key, fn),
		off: (key) => events.delete(key),
	}
	const props = reactive({ doc: { ...document }, state: document.state })
	const scope = effectScope()
	t.after(() => scope.stop())
	const groups = scope.run(() =>
		load(
			"components/WorkflowRecipients.vue",
			{
				defineProps: () => props,
				inject: () => socket,
				call: async () => new Promise((resolve) => waiting.push(resolve)),
			},
			"groups"
		)
	)
	const rows = [{ state: document.state, names: ["Current"] }]
	props.doc = { ...document, name: "L-2" }
	await nextTick()
	waiting[1](rows)
	waiting[0]([{ state: document.state, names: ["Former"] }])
	await new Promise(setImmediate)
	assert.deepEqual(groups.value, rows)
	const update = events.get("workflow_recipients_changed")
	update(document)
	assert.deepEqual(groups.value, rows)
	update(props.doc)
	assert.deepEqual(groups.value, [])
	props.state = "Approved"
	await nextTick()
	waiting[2](rows)
	await new Promise(setImmediate)
	assert.deepEqual(groups.value, [])
	scope.stop()
	assert.equal(events.size, 0)
})
