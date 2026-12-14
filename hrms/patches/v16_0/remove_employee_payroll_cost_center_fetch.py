import frappe


def execute():
	frappe.db.set_value(
		"Custom Field",
		{"dt": "Employee", "fieldname": "payroll_cost_center", "fetch_from": "department.payroll_cost_center"},
		{"fetch_from": "", "fetch_if_empty": 0},
		update_modified=False,
	)
	frappe.clear_cache(doctype="Employee")
