from odoo import _, models


class StockValuationReport(models.AbstractModel):
    _inherit = 'stock_account.stock.valuation.report'

    def _get_report_data(self, date=False, product_category=False, warehouse=False):
        data = super()._get_report_data(date=date, product_category=product_category, warehouse=warehouse)
        return data
