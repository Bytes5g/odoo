import base64
import json

from odoo import api, fields, models
from odoo.exceptions import UserError
from urllib.parse import urlencode


class IrAttachment(models.Model):
    _inherit = 'ir.attachment'

    is_l10n_in_government_document = fields.Boolean(string="govt document")

    @api.model
    def _l10n_in_generate_json_attachment(self, name, data, model, record_id, company_id):
        """
        Generates a JSON attachment linked to a record.

        :param name: Base name of the file (e.g., invoice number)
        :param data: Python dictionary to be dumped into JSON
        :param model: Model name as a string (e.g., 'account.move')
        :param record_id: ID of the record to link the attachment to
        :param company_id: Optional company ID; defaults to current user's company
        """
        json_data = base64.b64encode(json.dumps(data).encode())
        attachment = self.search([
            ('name', '=', name),
            ('res_model', '=', model),
            ('res_id', '=', record_id),
            ('company_id', '=', company_id),
            ('mimetype', '=', 'application/json'),
        ], limit=1)
        if attachment:
            attachment.write({
                'datas': json_data,
            })
            return attachment
        else:
            attachment = self.create({
                'name': name,
                'datas': base64.b64encode(json.dumps(data).encode()),
                'res_model': model,
                'res_id': record_id,
                'mimetype': 'application/json',
                'company_id': company_id,
                'is_l10n_in_government_document': True,
            })
            return attachment

    @api.ondelete(at_uninstall=False)
    def _unlink_except_l10n_in_government_document(self):
        """
        Prevents the deletion of attachments related to government-issued documents.
        """
        for attachment in self:
            if attachment.is_l10n_in_government_document:
                raise UserError(self.env._("You cannot delete an attachment which you have sent to or received from the government"))

    def action_download_l10n_in_government_document_json(self, att_id):
        params = urlencode({
            'id': att_id,
            'download': 'true',
        })
        return {'type': 'ir.actions.act_url', 'url': '/web/content/?'+params}
