import { createResource, toast } from "frappe-ui"
import { computed } from "vue"
import { __ } from "@/plugins/translationsPlugin"
import { userResource } from "@/data/user"

export default function useWorkflow(doctype) {
	const workflowDoc = createResource({
		url: "hrms.api.get_workflow",
		params: { doctype: doctype },
		cache: ["hrms:workflow", doctype],
	})
	workflowDoc.reload()

	const hasWorkflow = computed(() => {
		const workflowData = workflowDoc?.data
		return Boolean(Object.keys(workflowData || {}).length > 0)
	})

	const getWorkflowStateField = () => {
		return workflowDoc.data?.workflow_state_field || ""
	}

	const getDefaultState = (docstatus) => {
		return workflowDoc.data?.states?.find((state) => state.doc_status == docstatus)?.state
	}

	const getTransitions = async (doc) => {
		const transitions = createResource({
			url: "frappe.model.workflow.get_transitions",
			params: { doc, for_menu: true },
			transform: (data) => {
				const user = userResource.data?.name
				// apply_workflow uses the last matching row for each action.
				const matching = new Map(data.map((row) => [row.action, row]))
				return [...matching.values()]
					.filter(
						(row) => user === "Administrator" || row.allow_self_approval || user !== doc.owner
					)
					.map((row) => row.action)
			},
		})

		return await transitions.reload()
	}

	const getDocumentStateRoles = (state) => {
		return workflowDoc.data?.states.filter((s) => s.state == state).map((s) => s.allow_edit)
	}

	const isReadOnly = (doc) => {
		const state_fieldname = workflowDoc.data?.workflow_state_field
		if (!state_fieldname) return false

		const state = doc[state_fieldname] || getDefaultState(doc.docstatus)

		const roles = getDocumentStateRoles(state)
		return !roles.some((role) => userResource.data.roles.includes(role))
	}

	const applyWorkflow = async (doc, action) => {
		const label = __(action, null, doc.doctype)
		const request = createResource({
			url: "frappe.model.workflow.apply_workflow",
			params: { doc: doc, action: action },
			onSuccess() {
				toast({
					title: __("Success"),
					text: __("Completed {0}", [label]),
					icon: "check-circle",
					position: "bottom-center",
					iconClasses: "text-green-500",
				})
			},
			onError() {
				toast({
					title: __("Error"),
					text: __("Could not complete {0}", [label]),
					icon: "alert-circle",
					position: "bottom-center",
					iconClasses: "text-red-500",
				})
			},
		})
		await request.reload()
	}

	return {
		hasWorkflow,
		workflowDoc,
		getWorkflowStateField,
		getTransitions,
		getDocumentStateRoles,
		isReadOnly,
		applyWorkflow,
	}
}
