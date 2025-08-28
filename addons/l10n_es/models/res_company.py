from odoo import models


class Company(models.Model):
    _inherit = 'res.company'

    def _map_localized_eu_oss_taxes(self, foreign_tax):
        foreign_tax.l10n_es_type = 'no_sujeto_loc'
        super()._map_localized_eu_oss_taxes(foreign_tax)
