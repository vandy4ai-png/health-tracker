import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'

export default function Home() {
  const { user } = useAuth()

  return (
    <section className="card">
      <h1>Welcome, {user.full_name}</h1>
      <dl>
        <dt>Email</dt>
        <dd>{user.email}</dd>
        <dt>Mobile</dt>
        <dd>{user.mobile}</dd>
      </dl>
      <p>
        <Link to="/profile">View your profile and targets</Link>
      </p>
      <p>
        <Link to="/calories">Log your meals</Link>
      </p>
      <p>
        <Link to="/activity">Log your activity</Link>
      </p>
    </section>
  )
}
