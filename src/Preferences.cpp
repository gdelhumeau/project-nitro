// **********************************************************************
//                            Project Nitro
//                        ---------------------
//
//  File        : Preferences.cpp
//  Description : Games preferences
//  Author      : Guillaume Delhumeau <guillaume.delhumeau@gmail.com>
//  License     : GNU General Public License 3
//
// **********************************************************************

#include "Preferences.h"

/************************************************************************/
/* Global instance                                                      */
/************************************************************************/
Preferences g_preferences;

/************************************************************************/
/* Constructor                                                          */
/************************************************************************/
Preferences::Preferences()
{
	render_target = OPENGL_2;
	fullscreen = false;
}

/************************************************************************/
/* Write preferences into file                                          */
/************************************************************************/
void Preferences::write()
{

}