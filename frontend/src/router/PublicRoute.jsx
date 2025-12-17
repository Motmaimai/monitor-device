import { Navigate } from 'react-router-dom';

const PublicRoute = ({ children }) => {
  if (window.localStorage.getItem('isLoggedIn')) {
    const auth = JSON.parse(window.localStorage.getItem('auth'));
    if (auth?.current?.role === 'tracker') {
      return <Navigate to="/device" replace />;
    }
    return <Navigate to="/" replace />;
  } else return <>{children}</>;
};

export default PublicRoute;
