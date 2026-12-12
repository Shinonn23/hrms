# Copyright (c) 2015, Frappe Technologies Pvt. Ltd. and Contributors
# License: GNU General Public License v3. See license.txt


import frappe
from frappe import _
from frappe.utils import get_year_start

from hrms.hr.report.employee_leave_balance import employee_leave_balance
from hrms.hr.utils import get_leave_period


def execute(filters=None):
	leave_types = employee_leave_balance.get_leave_types()

	columns = get_columns(leave_types)
	data = get_data(filters, leave_types)

	return columns, data


def get_columns(leave_types):
	columns = [
		_("Employee") + ":Link/Employee:150",
		_("Employee Name") + "::200",
		_("Department") + ":Link/Department:150",
	]

	for leave_type in leave_types:
		columns.append(_(leave_type) + ":Float:160")

	return columns


def get_data(filters, leave_types):
	periods = get_leave_period(filters.date, filters.date, filters.company)
	detail_filters = frappe._dict(
		filters,
		from_date=periods[0].from_date if periods else get_year_start(filters.date),
		to_date=filters.date,
		consolidate_leave_types=False,
	)
	employees = employee_leave_balance.get_employees(detail_filters)
	balances = {
		(row.employee, row.leave_type): row.closing_balance
		for row in employee_leave_balance.get_data(detail_filters, employees)
	}
	return [
		[
			employee.name,
			employee.employee_name,
			employee.department,
			*(balances.get((employee.name, leave_type), 0) for leave_type in leave_types),
		]
		for employee in employees
	]
