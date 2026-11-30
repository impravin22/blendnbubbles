import React from 'react';
import { Link } from 'react-router-dom';
import usePageMeta from './usePageMeta';

function NotFound() {
  usePageMeta({
    title: 'Page not found | Blend N Bubbles',
    description: 'This page does not exist. See the menu or find the shop.',
    path: '',
    isIndexed: false,
  });
  return (
    <div className="page">
      <div className="wrap">
        <div className="top">
          <h1 tabIndex={-1}>This page isn’t here</h1>
          <p className="lead">The link may be old or mistyped.</p>
        </div>
        <div className="row">
          <Link className="btn btn-main" to="/menu">See the menu</Link>
          <Link className="btn btn-more" to="/">Go to the home page</Link>
        </div>
      </div>
    </div>
  );
}

export default NotFound;
