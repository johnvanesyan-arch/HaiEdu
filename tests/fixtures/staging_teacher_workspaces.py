"""Synthetic text-only authoring/review journey; no learner progress is seeded."""
import uuid
from staging_pilot import seed_writing


def seed_teacher_workspaces(database, fixture):
    with database.connect() as connection:
        reviewer = str(uuid.uuid4())
        # Same legitimate non-login fixture reviewer as the pilot journey.
        connection.execute('INSERT INTO auth.users(id) VALUES (%s)', [reviewer])
        connection.execute('DELETE FROM profiles WHERE id=%s', [reviewer])
        connection.execute("INSERT INTO profiles(id,role,display_name) VALUES (%s,'content_admin','Synthetic non-login reviewer')", [reviewer])
        for school in fixture['schools']:
            school['reviewer'] = reviewer
            seed_writing(connection, school)
        connection.execute("NOTIFY pgrst,'reload schema'")


def verify_teacher_workspaces(connection):
    expected = {'auth.sessions': 0, 'teacher_task_drafts': 2,
                'teacher_task_deliveries': 2, 'teacher_task_submissions': 2,
                'teacher_task_reviews': 2, 'writing_assignments': 2,
                'written_work': 2, 'written_submissions': 2, 'written_reviews': 2,
                'learning_sessions': 0, 'attempts': 0, 'private.actor_rate_buckets': 0}
    counts = {table: connection.execute('SELECT count(*) FROM ' + table).fetchone()[0]
              for table in expected}
    assert counts == expected, counts
    return {'teacherWorkspaceDatabaseCounts': counts, 'nonLoginSyntheticReviewers': 1,
            'actualSignedInAccounts': 4, 'storageHttpAcceptanceClaimed': False}
