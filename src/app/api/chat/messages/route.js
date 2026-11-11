import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/app/lib/auth';
import { getSql } from '@/app/lib/db';
import { v4 as uuidv4 } from 'uuid';

export async function GET(req) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }

    const otherUserUuid = new URL(req.url).searchParams.get('user')
    if (!otherUserUuid) {
      return NextResponse.json(
        { message: 'A valid user id is required' },
        { status: 400 }
      );
    }

    const sql = getSql();
    const messages = await sql.query(
      `
        SELECT uuid, sender_id, receiver_id, message, created_at
        FROM chat
        WHERE (sender_id = $1::uuid AND receiver_id = $2::uuid)
           OR (sender_id = $2::uuid AND receiver_id = $1::uuid)
        ORDER BY created_at ASC
      `,
      [user.uuid, otherUserUuid]
    );

    return NextResponse.json({ messages }, { status: 200 });
  } catch (error) {
    console.error(error);
    return NextResponse.json(
      { message: 'Internal server error' },
      { status: 500 }
    );
  }
}

export async function POST(req) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }

    let body;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json(
        { message: 'A valid JSON body is required' },
        { status: 400 }
      );
    }

    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return NextResponse.json(
        { message: 'A valid message body is required' },
        { status: 400 }
      );
    }

    const receiverUuid =
      typeof body.receiverUuid === 'string' ? body.receiverUuid.trim() : '';
    const message = typeof body.message === 'string' ? body.message.trim() : '';
    const uuidPattern =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

    if (!uuidPattern.test(receiverUuid)) {
      return NextResponse.json(
        { message: 'A valid recipient is required' },
        { status: 400 }
      );
    }

    if (!message || message.length > 5000) {
      return NextResponse.json(
        { message: 'Message must be between 1 and 5000 characters' },
        { status: 400 }
      );
    }

    const sql = getSql();
    const messages = await sql.query(
      `
        INSERT INTO chat (uuid, sender_id, receiver_id, message)
        SELECT $1::uuid, $2::uuid, users.uuid, $4
        FROM users
        WHERE users.uuid = $3::uuid
          AND users.uuid <> $2::uuid
        RETURNING uuid, sender_id, receiver_id, message, created_at
      `,
      [uuidv4(), user.uuid, receiverUuid, message]
    );

    if (!messages.length) {
      return NextResponse.json(
        { message: 'Recipient not found' },
        { status: 404 }
      );
    }

    return NextResponse.json({ message: messages[0] }, { status: 201 });
  } catch (error) {
    console.error(error);
    return NextResponse.json(
      { message: 'Internal server error' },
      { status: 500 }
    );
  }
}
