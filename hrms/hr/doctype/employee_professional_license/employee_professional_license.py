"""Retain professional license records and expose app-provided access policy."""

import frappe
from frappe import _
from frappe.model.document import Document


def is_hr_manager(user=None):
	return any(
		frappe.call(provider, user=user)
		for provider in frappe.get_hooks("professional_license_report_access")
	)


def get_permission_query_conditions(user=None):
	providers = frappe.get_hooks("professional_license_access_query")
	if not providers:
		return "1=0"
	return " and ".join(f"({condition})" for provider in providers if (condition := frappe.call(provider, user=user)))


def has_permission(doc, ptype="read", user=None):
	return any(
		frappe.call(provider, doc=doc, ptype=ptype, user=user)
		for provider in frappe.get_hooks("professional_license_access")
	)


class EmployeeProfessionalLicense(Document):
	def before_save(self):
		if not frappe.get_hooks("professional_license_access"):
			frappe.throw(_("Install a professional license policy app to edit license records"), frappe.PermissionError)
