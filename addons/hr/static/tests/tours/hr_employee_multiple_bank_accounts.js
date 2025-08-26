import { registry } from "@web/core/registry";
import { stepUtils } from "@web_tour/tour_utils";

registry.category("web_tour.tours").add("hr_employee_multiple_bank_accounts_tour", {
    url: "/odoo",
    steps: () => [
        stepUtils.showAppsMenuItem(),
        {
            content: "Open Employees app",
            trigger: ".o_app[data-menu-xmlid='hr.menu_hr_root']",
            run: "click",
        },
        {
            content: "Open an Employee Profile",
            trigger: ".o_kanban_record:contains('Johnny H.')",
            run: "click",
        },
        {
            content: "Open personal tab",
            trigger: ".nav-link:contains('Personal')",
            run: "click",
        },
        {
            content: "wait",
            trigger: "input#bank_account_ids_2",
            run: "edit 1",
        },
        {
            content: "wait",
            trigger: ".dropdown-item:contains('Create and edit')",
            run: "click",
        },
        {
            content: "wait",
            trigger: "input#acc_number_0",
            run: "edit 1",
        },
        {
            content: "wait",
            trigger: ".o_form_button_save:contains('Save')",
            run: "click",
        },
        {
            content: "wait",
            trigger: "input#bank_account_ids_2",
            run: "edit 2",
        },
        {
            content: "wait",
            trigger: ".dropdown-item:contains('Create and edit')",
            run: "click",
        },
        {
            content: "wait",
            trigger: "input#acc_number_0",
            run: "edit 2",
        },
        {
            content: "wait",
            trigger: ".o_form_button_save:contains('Save')",
            run: "click",
        },
        {
            content: "wait",
            trigger: "input#bank_account_ids_1",
            run: "edit 3",
        },
        {
            content: "wait",
            trigger: ".dropdown-item:contains('Create and edit')",
            run: "click",
        },
        {
            content: "wait",
            trigger: "input#acc_number_0",
            run: "edit 3",
        },
        {
            content: "wait",
            trigger: ".o_form_button_save:contains('Save')",
            run: "click",
        },

        {
            content: "wait",
            trigger: ".fa-cloud-upload",
            run: "click",
        },
    ],
});
