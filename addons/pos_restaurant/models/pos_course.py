from odoo import api, fields, models, _
from odoo.exceptions import ValidationError


class PosCourse(models.Model):
    _name = 'pos.course'
    _description = 'POS Course'
    _inherit = ['pos.load.mixin']
    _order = 'sequence'

    def _default_sequence(self):
        return (self.search([], order="sequence desc", limit=1).sequence or 0) + 1

    name = fields.Char(string="Course Name", required=True)
    sequence = fields.Integer(string="Sequence", default=_default_sequence)
    category_ids = fields.Many2many('pos.category', string="Pos Category", required=True)

    _name_unique = models.Constraint(
        'unique (name)',
        'A course with this name already exists',
    )

    @api.constrains('category_ids')
    def _check_unique_category(self):
        for rec in self:
            if not rec.category_ids:
                continue

            dup = self.search([
                ('id', '!=', rec.id),
                ('category_ids', 'in', rec.category_ids.ids),
            ], limit=1)
            if dup:
                overlapping = rec.category_ids & dup.category_ids

                raise ValidationError(_(
                    "Category '%(category)s' is already assigned to course '%(course)s'.",
                    category=", ".join(overlapping.mapped("name")),
                    course=dup.name,
                ))

    @api.model
    def _load_pos_data_domain(self, data, config):
        return []

    @api.model
    def _load_pos_data_fields(self, config):
        return ['name', 'sequence', 'category_ids']
