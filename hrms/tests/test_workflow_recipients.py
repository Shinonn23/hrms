import unittest
from unittest.mock import patch

import frappe

from hrms.api import get_workflow_recipients


class TestWorkflowRecipients(unittest.TestCase):
	def setUp(self):
		self.session = self.enterContext(patch.object(frappe, "session", frappe._dict(user="reader")))
		self.hooks = self.enterContext(patch.object(frappe, "get_hooks", return_value=["app.current"]))
		self.get_doc = self.enterContext(patch.object(frappe, "get_doc"))
		self.provider = self.enterContext(patch.object(frappe, "get_attr"))

	def test_requires_permission_before_requesting_people(self):
		self.get_doc.side_effect = frappe.PermissionError
		with self.assertRaises(frappe.PermissionError):
			get_workflow_recipients("Leave Application", "L-1")
		self.get_doc.assert_called_once_with("Leave Application", "L-1", check_permission="read")
		self.provider.assert_not_called()

	def test_excludes_guests_and_sites_without_assignments(self):
		self.session.user = "Guest"
		self.assertEqual(get_workflow_recipients("Leave Application", "L-1"), [])
		self.session.user = "reader"
		self.hooks.return_value = []
		self.assertEqual(get_workflow_recipients("Leave Application", "L-1"), [])
		self.get_doc.assert_not_called()
		self.provider.assert_not_called()

	def test_uses_one_provider_with_the_readable_document(self):
		self.hooks.return_value = ["other.app", "app.current"]
		self.provider.return_value.return_value = [{"names": ["Approver"]}]
		self.assertEqual(get_workflow_recipients("Leave Application", "L-1"), [{"names": ["Approver"]}])
		self.hooks.assert_called_once_with("hrms_workflow_recipients")
		self.provider.assert_called_once_with("app.current")
		self.provider.return_value.assert_called_once_with(self.get_doc.return_value)
