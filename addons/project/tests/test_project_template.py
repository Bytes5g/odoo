from odoo import Command
from odoo.exceptions import ValidationError
from odoo.addons.project.tests.test_project_base import TestProjectCommon


class TestProjectTemplates(TestProjectCommon):
    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        cls.project_template = cls.env["project.project"].create({
            "name": "Project Template",
            "is_template": True,
        })
        cls.task_inside_template = cls.env["project.task.template"].create({
            "name": "Task in Project Template",
            "project_id": cls.project_template.id,
        })

    def test_create_from_template(self):
        """
        Creating a project through the action should result in a non template copy
        """
        project = self.project_template.action_create_from_template()
        self.assertEqual(project.name, "Project Template", "The project name should be `Project Template`.")
        self.assertFalse(project.is_template, "The created Project should be a normal project and not a template.")
        self.assertFalse(project.partner_id, "The created Project should not have a customer.")

        template_task_count = self.env['project.task.template'].search_count([('project_id', '=', project.id)])
        self.assertEqual(template_task_count, 0, "The tasks of the template should be copied too.")

    def test_copy_template(self):
        """
        A copy of a template should be a template
        """
        copied_template = self.project_template.copy()
        self.assertEqual(copied_template.name, "Project Template (copy)", "The project name should be `Project Template` (copy).")
        self.assertTrue(copied_template.is_template, "The copy of the template should also be a template.")
        task_count = self.env['project.task.template'].search_count([('project_id', '=', copied_template.id)])
        self.assertEqual(task_count, 1, "The child of the template should be copied too.")

    def test_revert_template(self):
        """
        A revert of a template should not be a template
        """
        self.project_template.action_undo_convert_to_template()
        self.assertFalse(self.project_template.is_template, "The reverted template should become a normal template.")

    def test_tasks_dispatching_from_template(self):
        """
        The tasks of a project template should be dispatched to the new project according to the role-to-users mapping defined
        on the project template wizard.
        """
        role1, role2, role3, role4, role5 = self.env['project.role'].create([
            {'name': 'Developer'},
            {'name': 'Designer'},
            {'name': 'Project Manager'},
            {'name': 'Tester'},
            {'name': 'Product Owner'},
        ])
        project_template = self.env['project.project'].create({
            'name': 'Project template',
            'is_template': True,
            'task_template_ids': [
                Command.create({
                    'name': 'Task 1',
                    'role_ids': [role1.id, role3.id],
                }),
                Command.create({
                    'name': 'Task 2',
                    'role_ids': [role5.id, role4.id],
                }),
                Command.create({
                    'name': 'Task 3',
                    'role_ids': [role2.id, role5.id],
                }),
                Command.create({
                    'name': 'Task 4',
                    'role_ids': [role3.id],
                }),
                Command.create({
                    'name': 'Task 5',
                    'role_ids': [role5.id],
                }),
                Command.create({
                    'name': 'Task 6',
                }),
                Command.create({
                    'name': 'Task 7',
                    'role_ids': [role2.id, role3.id],
                    'user_ids': [self.user_projectuser.id, self.user_projectmanager.id],
                }),
            ],
        })
        user1, user2 = self.env['res.users'].create([
            {
                'name': 'Test User 1',
                'login': 'test1',
                'password': 'testuser1',
                'email': 'test1.test@example.com',
            },
            {
                'name': 'Test User 2',
                'login': 'test2',
                'password': 'testuser2',
                'email': 'test2.test@example.com',
            }
        ])
        wizard = self.env['project.template.create.wizard'].create({
            'template_id': project_template.id,
            'name': 'New Project from Template',
            'role_to_users_ids': [
                Command.create({
                    'role_id': role1.id,
                    'user_ids': [self.user_projectuser.id, self.user_projectmanager.id],
                }),
                Command.create({
                    'role_id': role2.id,
                    'user_ids': [user1.id],
                }),
                Command.create({
                    'role_id': role3.id,
                    'user_ids': [user2.id],
                }),
                Command.create({
                    'role_id': role4.id,
                    'user_ids': [self.user_projectuser.id],
                }),
            ],
        })
        new_project = wizard._create_project_from_template()

        self.assertEqual(
            new_project.task_ids.filtered(lambda t: t.name == 'Task 1').user_ids,
            self.user_projectuser + self.user_projectmanager + user2,
            'Task 1 should be assigned to the users mapped to `role1` and `role3`.',
        )
        self.assertEqual(
            new_project.task_ids.filtered(lambda t: t.name == 'Task 2').user_ids,
            self.user_projectuser,
            'Task 2 should be assigned to the users mapped to `role4`. As `role5` is not in the mapping.',
        )
        self.assertEqual(
            new_project.task_ids.filtered(lambda t: t.name == 'Task 3').user_ids,
            user1,
            'Task 3 should be assigned to the users mapped to `role2`. As `role5` is not in the mapping.',
        )
        self.assertEqual(
            new_project.task_ids.filtered(lambda t: t.name == 'Task 4').user_ids,
            user2,
            'Task 4 should be assigned to the users mapped to `role3`.'
        )
        self.assertFalse(
            new_project.task_ids.filtered(lambda t: t.name == 'Task 5').user_ids,
            'Task 5 should not be assigned to any user as `role5` is not in the mapping.',
        )
        self.assertFalse(
            new_project.task_ids.filtered(lambda t: t.name == 'Task 6').user_ids,
            'Task 6 should not be assigned to any user as it has no role.',
        )
        self.assertEqual(
            new_project.task_ids.filtered(lambda t: t.name == 'Task 7').user_ids,
            self.user_projectuser + self.user_projectmanager + user1 + user2,
            'Task 7 should be assigned to the users mapped to `role2` and `role3`, plus the users who were already assigned to the task.'
        )

    def test_project_template_convert_regular_project_with_sub_task_template(self):
        """
        Test converting a project template into a regular project and ensure that
        sub-task templates are also copied correctly

            Project Template A
               |
               └── Task Template A
                        |
                        └── Task Template B
                            |
                            ├── Task Template C
                            └── Task Template D
                                |
                                └── Task Template E
        """
        project_template = self.env["project.project"].create({
            "name": "Project Template",
            "is_template": True,
        })

        self.env["project.task.template"].create({
            "name": "Task Template A",
            "project_id": project_template.id,
            "child_ids": [
                Command.create({
                    "name": "Task Template B",
                    "child_ids": [
                        Command.create({
                            "name": "Task Template C"
                        }),
                        Command.create({
                            "name": "Task Template D",
                            "child_ids": [
                                Command.create({"name": "Task Template E"})
                            ]
                        }),
                    ]
                }),
            ],
        })
        project = project_template.action_create_from_template()
        expected_hierarchy = {
            "Task Template A": None,
            "Task Template B": "Task Template A",
            "Task Template C": "Task Template B",
            "Task Template D": "Task Template B",
            "Task Template E": "Task Template D",
        }
        self.assertEqual(project.task_count, len(expected_hierarchy), "Unexpected number of tasks created")

        for task in project.task_ids:
            expected_parent_name = expected_hierarchy[task.name]
            if expected_parent_name:
                self.assertEqual(
                    task.parent_id.name,
                    expected_parent_name,
                    f"Task '{task.name}' should have parent '{expected_parent_name}'",
                )
            else:
                self.assertFalse(
                    task.parent_id,
                    f"Task '{task.name}' should not have a parent",
                )

    def test_project_convert_project_template_with_subtask(self):
        """
            Test converting a regular project into a project template and ensure that
            sub-tasks are copied correctly

            Project A
               |
               └── Task A
                        |
                        └── Task B
                            |
                            ├── Task C
                            └── Task D
                                |
                                └── Task E
        """
        project = self.env["project.project"].create({
            "name": "Project",
        })

        self.env["project.task"].create({
            "name": "Task A",
            "project_id": project.id,
            "child_ids": [
                Command.create({
                    "name": "Task B",
                    "child_ids": [
                        Command.create({
                            "name": "Task C"
                        }),
                        Command.create({
                            "name": "Task D",
                            "child_ids": [
                                Command.create({"name": "Task E"})
                            ]
                        }),
                    ]
                }),
            ],
        })
        project_template_data = project.action_create_template_from_project()
        project_id = project_template_data.get('params')['project_id']
        project_template = self.env['project.project'].browse(project_id)
        self.assertTrue(project_template.is_template, "Project should be converted into a project template")
        self.assertFalse(project.active, "Project should be archived")
        project_template = self.env['project.project'].browse(project_id)

        expected_hierarchy = {
            "Task A": None,
            "Task B": "Task A",
            "Task C": "Task B",
            "Task D": "Task B",
            "Task E": "Task D",
        }

        self.assertEqual(
            len(project_template.task_template_ids),
            len(expected_hierarchy),
            "Unexpected number of task templates created")

        for task_template in project_template.task_template_ids:
            expected_parent_name = expected_hierarchy[task_template.name]
            if expected_parent_name:
                self.assertEqual(
                    task_template.parent_id.name,
                    expected_parent_name,
                    f"Task Template '{task_template.name}' should have parent '{expected_parent_name}'",
                )
            else:
                self.assertFalse(
                    task_template.parent_id,
                    f"Task Template '{task_template.name}' should not have a parent",
                )

    def test_project_convert_project_template_with_depends_task_same_project(self):
        """
            Test converting a project into a project template and ensure that dependent
            tasks within the same project are copied correctly

            Project A
               |
               └── Task A
                        |
                        ├── Task B
                        └── Task C
        """
        project = self.env["project.project"].create({"name": "Project A"})

        task_a = self.env["project.task"].create({
            "name": "Task A",
            "project_id": project.id,
        })
        task_b = self.env["project.task"].create({
            "name": "Task B",
            "project_id": project.id,
        })
        task_c = self.env["project.task"].create({
            "name": "Task C",
            "project_id": project.id,
        })

        task_a.depend_on_ids = [Command.set((task_b + task_c).ids)]

        project_template_data = project.action_create_template_from_project()
        project_id = project_template_data.get('params')['project_id']
        project_template = self.env['project.project'].browse(project_id)

        template_tasks = project_template.task_template_ids
        task_template_a = template_tasks.filtered(lambda t: t.name == "Task A")
        task_template_b = template_tasks.filtered(lambda t: t.name == "Task B")
        task_template_c = template_tasks.filtered(lambda t: t.name == "Task C")
        # Dependencies must be preserved
        self.assertIn(
            task_template_b, task_template_a.depend_on_ids,
            "Template Task A should depend on Template Task B"
        )
        self.assertIn(
            task_template_c, task_template_a.depend_on_ids,
            "Template Task A should depend on Template Task C"
        )

    def test_project_template_convert_project_with_depends_task_same_project_template(self):
        """
            Test converting a project template into a project and ensure that dependent
            tasks within the same template are copied correctly.

            Project Template A
               |
               └── Task Template A
                        |
                        ├── Task Template B
                        └── Task Template C
        """
        project_template = self.env["project.project"].create({"name": "Project A", "is_template": True})

        task_template_a = self.env["project.task.template"].create({
            "name": "Task Template A",
            "project_id": project_template.id,
        })
        task_template_b = self.env["project.task.template"].create({
            "name": "Task Template B",
            "project_id": project_template.id,
        })
        task_template_c = self.env["project.task.template"].create({
            "name": "Task Template C",
            "project_id": project_template.id,
        })

        task_template_a.depend_on_ids = [Command.set((task_template_b + task_template_c).ids)]

        project = project_template.action_create_from_template()

        task_a = project.task_ids.filtered(lambda t: t.name == "Task Template A")
        task_b = project.task_ids.filtered(lambda t: t.name == "Task Template B")
        task_c = project.task_ids.filtered(lambda t: t.name == "Task Template C")

        # Dependencies must be preserved
        self.assertIn(
            task_b, task_a.depend_on_ids,
            "Task A should depend on Task B"
        )
        self.assertIn(
            task_c, task_a.depend_on_ids,
            "Task A should depend on Task C"
        )

    def test_project_template_convert_project_with_depends_task_diffrent_project_template(self):
        """
            Test converting a project template into a project and ensure that dependent tasks linked to a
            different project template raise a ValidationError

            Project Template A
               |
               └── Task Template A
                        |
                        ├── Task Template B

            Project Template B
               |
               └── Task Template B
        """

        project_template_a = self.env["project.project"].create({"name": "Project A", "is_template": True})
        project_template_b = self.env["project.project"].create({"name": "Project B", "is_template": True})

        task_template_a = self.env["project.task.template"].create({
            "name": "Task Template A (project A)",
            "project_id": project_template_a.id,
        })
        task_template_b = self.env["project.task.template"].create({
            "name": "Task Template A (project B)",
            "project_id": project_template_b.id,
        })

        task_template_a.depend_on_ids = [Command.set(task_template_b.ids)]
        with self.assertRaises(ValidationError):
            project_template_a.action_undo_convert_to_template()

    def test_project_convert_project_template_with_depends_task_diffrent_project_template(self):
        """
            Test converting a project into a project template and ensure that
            dependent tasks linked to a different project template raise a ValidationError

            Project A
               |
               └── Task A
                        |
                        ├── Task B

            Project B
               |
               └── Task B
        """

        project_a = self.env["project.project"].create({"name": "Project A"})
        project_b = self.env["project.project"].create({"name": "Project B"})

        task_a = self.env["project.task"].create({
            "name": "Task A (project A)",
            "project_id": project_a.id,
        })
        task_b = self.env["project.task"].create({
            "name": "Task B (project B)",
            "project_id": project_b.id,
        })

        task_a.depend_on_ids = [Command.set(task_b.ids)]
        with self.assertRaises(ValidationError):
            project_a.action_create_template_from_project()

    def test_project_task_template_convert_task(self):
        """
            Test converting a project task template into a regular task and
            ensure all fields and relations are copied correctly.
        """
        project_template = self.env["project.project"].create({
            "name": "Project template",
            "is_template": True,
        })
        milestone = self.env['project.milestone'].with_context({'mail_create_nolog': True}).create({
            'name': 'Test Milestone',
            'project_id': project_template.id,
        })

        project_roles = self.env['project.role'].create([
            {'name': 'Developer'},
            {'name': 'Designer'},
        ])

        task_template = self.env["project.task.template"].create({
            "name": "Task Template",
            "project_id": project_template.id,
            'tag_ids': [Command.create({"name": "Bar", "name": "foo"})],
            'user_ids': [self.user_projectuser.id, self.user_projectmanager.id],
            'role_ids': project_roles.ids,
            'date_deadline': '2021-09-26',
            'milestone_id': milestone.id,
        })
        task_id = task_template.action_create_from_template()
        task = self.env['project.task'].browse(task_id)

        self.assertEqual(task_template.project_id, task.project_id, "Project should be same as template's project")
        self.assertEqual(task.name, task_template.name, "Name should be copied from template")
        self.assertEqual(set(task.tag_ids.mapped("name")), set(task_template.tag_ids.mapped("name")), "Tags should be copied")
        self.assertEqual(set(task.user_ids.ids), set(task_template.user_ids.ids), "Assigned users should be copied")
        self.assertEqual(task.milestone_id, task_template.milestone_id, "Milestone should be copied")

    def test_project_task_convert_project_task_template(self):
        """
        Test converting a regular project task into a task template and
        ensure all fields and relations are copied correctly.
        """
        project_template = self.env["project.project"].create({
            "name": "Project template",
            "is_template": True,
        })
        milestone = self.env['project.milestone'].with_context({'mail_create_nolog': True}).create({
            'name': 'Test Milestone',
            'project_id': project_template.id,
        })

        project_roles = self.env['project.role'].create([
            {'name': 'Developer'},
            {'name': 'Designer'},
        ])

        task = self.env["project.task"].create({
            "name": "Task",
            "project_id": project_template.id,
            'tag_ids': [Command.create({"name": "Bar", "name": "foo"})],
            'user_ids': [self.user_projectuser.id, self.user_projectmanager.id],
            'role_ids': project_roles.ids,
            'date_deadline': '2021-09-26',
            'milestone_id': milestone.id,
        })
        action = task.action_convert_to_template()
        template_res_id = action.get('params')['template_res_id']
        task_template = self.env['project.task.template'].browse(template_res_id)

        self.assertEqual(task_template.project_id, task.project_id, "Project should be same as template's project")
        self.assertEqual(task.name, task_template.name, "Name should be copied from template")
        self.assertEqual(set(task.tag_ids.mapped("name")), set(task_template.tag_ids.mapped("name")), "Tags should be copied")
        self.assertEqual(set(task.user_ids.ids), set(task_template.user_ids.ids), "Assigned users should be copied")
        self.assertEqual(task.date_deadline, task_template.date_deadline, "Deadline should be copied")
        self.assertEqual(task.milestone_id, task_template.milestone_id, "Milestone should be copied")

    def test_recurrence_project_template_convert_regular_project(self):
        """
        Test recurrence of project template when converting to regular project
        Steps:
            - Create two template task stages.
            - Create a project template.
            - Create a recurring task template.
            - Verify initial recurrence task template.
            - Mark the task template as done.
            - Verify recurrence creates a new task.
            - Convert the project template into a regular project.
            - Verify tasks in the created project.
        """
        stage_a = self.env['project.task.type'].create({'name': 'a'})
        stage_b = self.env['project.task.type'].create({'name': 'b'})
        project_template_recurring = self.env['project.project'].with_context({'mail_create_nolog': True}).create({
            "name": 'Project Template Recurring',
            "is_template": True,
            "type_ids": [Command.set((stage_a + stage_b).ids)],
        })
        task_template_recurring = self.env['project.task.template'].create({
            'name': "Recurring Task template",
            'project_id': project_template_recurring.id,
            'recurring_task': True,
            'repeat_interval': 2,
            'repeat_unit': 'week',
            'repeat_type': 'forever',
        })
        self.assertEqual(len(task_template_recurring.recurrence_id.template_task_ids), 1, "recurrence should have a single task")
        task_template_recurring.state = '1_done'
        self.assertEqual(len(task_template_recurring.recurrence_id.template_task_ids), 2, "a new occurrence should have been created")
        project = project_template_recurring.action_create_from_template()
        self.assertEqual(project.task_count, 2, "a new occurrence should have been created")

        recurring_task = project.task_ids[0]

        self.assertEqual(task_template_recurring.name, recurring_task.name, "Task name mismatch")
        self.assertTrue(task_template_recurring.recurring_task, "Task should be recurring")
        self.assertEqual(task_template_recurring.repeat_unit, recurring_task.repeat_unit, "Task repeat unit mismatch")
        self.assertEqual(task_template_recurring.repeat_type, recurring_task.repeat_type, "Task repeat type mismatch")
        self.assertEqual(task_template_recurring.repeat_interval, recurring_task.repeat_interval, "Task repeat interval mismatch")

    def test_recurrence_project_convert_project_template(self):
        """
        Test Recurrence of Project Task Template When Converting to Project
        Steps:
            - Create two task stages.
            - Create a project.
            - Create a recurring task.
            - Verify initial recurrence task.
            - Mark the task as done.
            - Verify recurrence creates a new task.
            - Convert the project template into a project template.
            - Verify tasks template in the created project template.
        """
        stage_a = self.env['project.task.type'].create({'name': 'a'})
        stage_b = self.env['project.task.type'].create({'name': 'b'})
        project_recurring = self.env['project.project'].with_context({'mail_create_nolog': True}).create({
            "name": 'Project Recurring',
            "type_ids": [Command.set((stage_a + stage_b).ids)],
        })
        recurring_task = self.env['project.task'].create({
            'name': "Recurring Task",
            'project_id': project_recurring.id,
            'recurring_task': True,
            'repeat_interval': 2,
            'repeat_unit': 'week',
            'repeat_type': 'forever',
        })
        self.assertEqual(len(recurring_task.recurrence_id.task_ids), 1, "recurrence should have a single task")
        recurring_task.state = '1_done'
        self.assertEqual(len(recurring_task.recurrence_id.task_ids), 2, "a new occurrence should have been created")
        project_template_action = project_recurring.action_create_template_from_project()
        project_template_id = project_template_action.get('params')['project_id']
        project_template = self.env['project.project'].browse(project_template_id)
        self.assertEqual(len(project_template.task_template_ids), 2, "a new occurrence should have been created")

        task_template = project_template.task_template_ids[0]

        self.assertEqual(task_template.name, recurring_task.name, "Task template name mismatch")
        self.assertTrue(task_template.recurring_task, "Task template should be recurring")
        self.assertEqual(task_template.repeat_unit, recurring_task.repeat_unit, "Task template repeat unit mismatch")
        self.assertEqual(task_template.repeat_type, recurring_task.repeat_type, "Task template repeat type mismatch")
        self.assertEqual(task_template.repeat_interval, recurring_task.repeat_interval, "Task template repeat interval mismatch")

    def test_task_convert_task_template_with_depend_task(self):
        """
        Test converting a task with dependencies to a task template and back.

        Steps:
        1. Create a project with mail notifications disabled.
        2. Create a main task and two dependent tasks in the project.
        3. Set the main task to depend on the two tasks.
        4. Convert the main task to a task template.
        5. Verify that the dependent tasks are correctly copied to the template.
        6. Convert the template back to a regular task.
        7. Verify that the dependent task templates are correctly copied to the new task.
        """
        project = self.env['project.project'].with_context({'mail_create_nolog': True}).create({
            "name": 'Project',
        })

        task = self.env['project.task'].create({
            'name': "Task",
            'project_id': project.id,
        })

        task_b = self.env["project.task"].create({
            "name": "Task B (Depend)",
            "project_id": project.id,
        })
        task_c = self.env["project.task"].create({
            "name": "Task C (Depend)",
            "project_id": project.id,
        })
        task.depend_on_ids = [Command.set([task_b.id, task_c.id])]

        action = task.action_convert_to_template()
        template_id = action.get('params')['template_res_id']
        task_template = self.env['project.task.template'].browse(template_id)

        self.assertListEqual(
            task_template.depend_on_ids.mapped('name'),
            task.depend_on_ids.mapped('name'),
            "Dependent tasks do not match after conversion to template"
        )

        task_action = task_template.action_undo_convert_to_template()
        task_id = task_action.get('params')['res_id']
        task1 = self.env['project.task'].browse(task_id)
        self.assertListEqual(
            task_template.depend_on_ids.mapped('name'),
            task1.depend_on_ids.mapped('name'),
            "Dependent tasks do not match after converting template back to task"
        )

    def test_recurring_task_to_task_template_back_to_task(self):
        """
        Test the full conversion cycle:
        - Create a recurring task and check new occurrences are generated.
        - Convert the recurring task into a task template and verify occurrences exist.
        - Undo the conversion back to a task and verify the recurrence is kept.

        Steps:
          1. Create two stages (a, b) and a project with recurrence enabled.
          2. Create a recurring task.
          3. Mark the task done → ensure a new occurrence is created.
          4. Convert the recurring task into a template.
          5. Ensure the recurrence still has two template tasks.
          6. Undo the conversion back to a task.
          7. Ensure the recurrence now has two regular tasks again.
        """
        stage_a = self.env['project.task.type'].create({'name': 'a'})
        stage_b = self.env['project.task.type'].create({'name': 'b'})

        project_recurring = self.env['project.project'].with_context({'mail_create_nolog': True}).create({
            "name": 'Project Recurring',
            "type_ids": [Command.set((stage_a + stage_b).ids)],
        })

        recurring_task = self.env['project.task'].create({
            'name': "Recurring Task",
            'project_id': project_recurring.id,
            'recurring_task': True,
            'repeat_interval': 2,
            'repeat_unit': 'week',
            'repeat_type': 'forever',
        })

        self.assertEqual(len(recurring_task.recurrence_id.task_ids), 1, "recurrence should have a single task")

        recurring_task.state = '1_done'
        self.assertEqual(len(recurring_task.recurrence_id.task_ids), 2, "a new occurrence should have been created")

        task_template_action = recurring_task.action_convert_to_template()
        task_template_id = task_template_action.get('params')['template_res_id']
        recurring_task_template = self.env['project.task.template'].browse(task_template_id)
        self.assertEqual(len(recurring_task_template.recurrence_id.template_task_ids), 2, "a new occurrence should have been created")

        # undo conversion back to task
        task_action = recurring_task_template.action_undo_convert_to_template()
        task_id = task_action.get('params')['res_id']
        new_recurring_task = self.env['project.task'].browse(task_id)

        self.assertEqual(len(new_recurring_task.recurrence_id.task_ids), 2, "a new occurrence should have been created")
