<template>
	<div
		v-if="groups.length"
		class="text-sm text-gray-700 py-3 break-words max-h-32 overflow-auto"
		aria-live="polite"
	>
		<div v-for="group in groups" :key="group.label">
			<strong>{{ group.label }}</strong> {{ group.names.join(", ") }}
			<details v-if="group.others.length">
				<summary class="cursor-pointer text-gray-900">{{ group.more }}</summary>
				{{ group.others.join(", ") }}
			</details>
		</div>
	</div>
</template>

<script setup>
import { inject, ref, watch } from "vue"
import { call } from "frappe-ui"

const props = defineProps({
	doc: { type: Object, required: true },
	state: String,
})

const groups = ref([])
const socket = inject("$socket", null)
const event = "workflow_recipients_changed"

watch(
	[() => props.doc, () => props.state, () => props.doc?.modified],
	([doc, state], _, onCleanup) => {
		groups.value = []
		if (!doc?.doctype || !doc.name || doc.docstatus === 2 || !state) return
		const { doctype, name } = doc
		let version = 0
		let timer

		async function refresh() {
			const current = ++version
			try {
				const data = await call("hrms.api.get_workflow_recipients", {
					doctype,
					docname: name,
				})
				if (current === version) groups.value = data.filter((row) => row.state === state)
			} catch {
				if (current === version) groups.value = []
			}
		}
		function changed(data) {
			if (data.doctype !== doctype || data.name !== name) return
			groups.value = []
			version++
			clearTimeout(timer)
			timer = setTimeout(refresh, 120)
		}
		function subscribe() {
			socket?.emit("doc_subscribe", doctype, name)
			refresh()
		}

		socket?.on(event, changed)
		socket?.on("connect", subscribe)
		subscribe()
		onCleanup(() => {
			version++
			clearTimeout(timer)
			socket?.off(event, changed)
			socket?.off("connect", subscribe)
			socket?.emit("doc_unsubscribe", doctype, name)
		})
	},
	{ immediate: true }
)
</script>
