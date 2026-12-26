# BEYOND TRAVELS - Sign In / Sign Out

Authentication is handled by the backend (`backend/`); see README.md.

- Accounts are stored in MongoDB. Passwords are hashed with bcrypt (cost 12).
- The session is an HTTP-only cookie (`bt.sid`), stored server-side in MongoDB, lasting 12 h.
- There is no demo account. Visitors register; the administrator is created by `npm run seed`.
- Sign-in is required for: Book Now / Book This Tour / custom inquiry, Send Hotel Inquiry, and My Travel (#dashboard).
- After sign-in the visitor returns to where they were and the form re-opens for review; nothing is submitted automatically.
- 5 failed sign-ins from one address block further attempts for 15 minutes.
