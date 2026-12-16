<template>
	<div
		v-if="actions.length > 0"
		:class="[
			props.view === 'form'
				? 'px-4 pt-4 pb-4 standalone:pb-safe-bottom sm:w-96 bg-white sticky bottom-0 w-full drop-shadow-xl z-40 border-t rounded-t-lg'
				: 'flex w-full flex-row items-center justify-between gap-3 sticky bottom-0 border-t z-[100] p-4',
		]"
	>
		<Button
			v-if="(props.view === 'form' && actions.length > 1) || actions.length > 2"
			:disabled="applying"
			@click="showActionSheet = true"
			class="w-full rounded py-5 text-base disabled:bg-gray-700 disabled:text-white"
			variant="solid"
		>
			<template #prefix>
				<FeatherIcon name="chevron-up" class="w-4" />
			</template>
			{{ __("Actions") }}
		</Button>

		<template v-else>
			<Button
				v-for="action in actions"
				:key="action.data.action"
				:disabled="applying"
				class="w-full py-5"
				:variant="action.variant"
				:theme="action.theme"
				@click="applyWorkflow(action.data)"
			>
				<template #prefix v-if="action.featherIcon">
					<FeatherIcon :name="action.featherIcon" class="w-4" />
				</template>
				{{ action.text }}
			</Button>
		</template>
	</div>

	<ion-action-sheet
		:buttons="sheetButtons"
		:is-open="showActionSheet"
		@didDismiss="applyWorkflow($event.detail.data)"
	>
	</ion-action-sheet>
</template>

<script setup>
import { IonActionSheet, modalController } from "@ionic/vue"
import { computed, ref, watch, inject } from "vue"
import { FeatherIcon } from "frappe-ui"

const props = defineProps({
	doc: {
		type: Object,
		required: true,
	},
	workflow: {
		type: Object,
		required: false,
	},
	view: {
		type: String,
		default: "form",
		validator: (value) => ["form", "actionSheet"].includes(value),
	},
})

const emit = defineEmits(["workflow-applied"])

const showActionSheet = ref(false)
const applying = ref(false)
const actions = ref([])
const __ = inject("$translate")
const sheetButtons = computed(() => [...actions.value, { text: __("Dismiss"), role: "cancel" }])

let revision = 0
watch(
	[
		() => props.doc,
		() => props.doc?.modified,
		() => props.doc?.[props.workflow?.getWorkflowStateField()],
	],
	async ([doc]) => {
		const version = ++revision
		showActionSheet.value = false
		actions.value = []
		if (!doc?.name || !props.workflow) return

		const transitions = await props.workflow.getTransitions(doc)
		if (version !== revision) return
		actions.value = transitions.map((action) => {
			const approve = /^approve/i.test(action)
			const destructive = /^(reject|cancel)\b/i.test(action)
			return {
				text: __(action, null, doc.doctype),
				role: destructive ? "destructive" : "",
				theme: approve ? "green" : destructive ? "red" : "gray",
				variant: approve ? "solid" : "subtle",
				featherIcon: approve ? "check" : destructive ? "x" : "",
				data: { action, version },
			}
		})
	},
	{ immediate: true }
)

const applyWorkflow = async (data) => {
	showActionSheet.value = false
	if (!data?.action || data.version !== revision || applying.value) return

	applying.value = true
	try {
		await props.workflow.applyWorkflow(props.doc, data.action)
		if (data.version !== revision) return
		actions.value = []
		if (props.view === "actionSheet") modalController.dismiss()
		emit("workflow-applied")
	} finally {
		applying.value = false
	}
}
</script>

<style scoped>
ion-action-sheet {
	--button-color: var(--text-gray-500);
}
</style>
