import { selectAuth } from '@/redux/auth/selectors';
import { useSelector } from 'react-redux';
import { Navigate } from 'react-router-dom';

const PublicRoute = ({ children }) => {
  const { current } = useSelector(selectAuth);
  if (window.localStorage.getItem('isLoggedIn')) {
    if (current.role == 'tracker') {
      return <Navigate to="/tracking" replace />;
    }
    return <Navigate to="/" replace />;
  } else return <>{children}</>;
};

export default PublicRoute;
