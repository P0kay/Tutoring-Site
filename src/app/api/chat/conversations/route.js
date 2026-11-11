import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/app/lib/auth';
import { getSql } from '@/app/lib/db';

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }

    const sql = getSql();
    const conversations = await sql.query(
      `
        SELECT
          u.uuid,
          u.first_name,
          u.last_name,
          u.email,
          MAX(c.created_at) AS last_message_at
        FROM chat c
        JOIN users u
          ON u.uuid = CASE
            WHEN c.sender_id = $1::uuid THEN c.receiver_id
            ELSE c.sender_id
          END
        WHERE c.sender_id = $1::uuid
           OR c.receiver_id = $1::uuid
        GROUP BY u.uuid, u.first_name, u.last_name, u.email
        ORDER BY MAX(c.created_at) DESC NULLS LAST
      `,
      [user.uuid]
    );

    return NextResponse.json(
      { conversations, currentUserUuid: user.uuid },
      { status: 200 }
    );
  } catch (error) {
    console.error(error);
    return NextResponse.json(
      { message: 'Internal server error' },
      { status: 500 }
    );
  }
}
